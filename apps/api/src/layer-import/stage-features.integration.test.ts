import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { auth, db, eq, operationMembers, operations, pool } from '@faufil/db'
import { generateId } from '@faufil/domain'
import { type Context, appRouter, createCallerFactory } from '@faufil/shared'
import { Hono } from 'hono'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createLayerImportRoutes } from './routes'
import { createLayerImportService } from './service'
import { createSafeFetcher } from './ssrf'
import { storedZip } from './test-zip'

// `/api/layer-import/features`: the objects of a reading handed to the POI and Zones
// lot wizard, in WGS84, with the same checks as `/commit`. Real GDAL and database.
const hasGdal = spawnSync('ogr2ogr', ['--version'], { encoding: 'utf8' }).status === 0
if (!hasGdal && process.env.CI) throw new Error('GDAL (ogr2ogr) is required for these tests')

const createCaller = createCallerFactory(appRouter)
const password = 'correct-horse-battery-staple'

interface Feature {
	geometry: { type: string; coordinates: unknown }
	properties: Record<string, string>
}

// `count` points named by a `nom` attribute; the first `inside` ones around Lyon.
function stations(count: number, inside = count) {
	return JSON.stringify({
		type: 'FeatureCollection',
		features: Array.from({ length: count }, (_, i) => ({
			type: 'Feature',
			properties: { nom: `Station ${i}`, capacite: i },
			geometry: {
				type: 'Point',
				coordinates: i < inside ? [4.8 + i / 10_000, 45.75] : [-3 + i / 10_000, 40],
			},
		})),
	})
}

// A MultiPolygon of two squares and a line, in Lambert 93 around Paris.
function lambert93Parcels() {
	const square = (x: number, y: number) => [
		[
			[x, y],
			[x + 80, y],
			[x + 80, y + 80],
			[x, y + 80],
			[x, y],
		],
	]
	return JSON.stringify({
		type: 'FeatureCollection',
		crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::2154' } },
		features: [
			{
				type: 'Feature',
				properties: { nom: 'Parcelles' },
				geometry: {
					type: 'MultiPolygon',
					coordinates: [square(652_000, 6_862_000), square(652_200, 6_862_000)],
				},
			},
			{
				type: 'Feature',
				properties: { nom: 'Point' },
				geometry: { type: 'Point', coordinates: [652_100, 6_862_100] },
			},
		],
	})
}

function ogr(args: string[]) {
	const result = spawnSync('ogr2ogr', args, { encoding: 'utf8' })
	if (result.status !== 0) throw new Error(`ogr2ogr failed: ${result.stderr}`)
}

async function signedIn(name: string) {
	const email = `stage-features-${crypto.randomUUID()}@example.test`
	const signUp = await auth.api.signUpEmail({ body: { email, password, name } })
	const signIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true })
	const cookie = (signIn.headers.get('set-cookie') ?? '').split(';')[0] as string
	const session = await auth.api.getSession({ headers: new Headers({ cookie }) })
	return { id: signUp.user.id, cookie, ctx: { session } as Context }
}

// Every object of a Lambert 93 source sits around Paris once read.
function expectAroundParis(features: Feature[]) {
	for (const feature of features) {
		const [lon, lat] = JSON.stringify(feature.geometry.coordinates)
			.match(/-?\d+(\.\d+)?/g)
			?.map(Number) as [number, number]
		expect(lon).toBeGreaterThan(2.2)
		expect(lon).toBeLessThan(2.5)
		expect(lat).toBeGreaterThan(48.7)
		expect(lat).toBeLessThan(49)
	}
}

describe.skipIf(!hasGdal)('layer import features for a POI and Zones lot', () => {
	let work: string
	let remote: http.Server
	let remoteBase: string
	let admin: Awaited<ReturnType<typeof signedIn>>
	let editor: Awaited<ReturnType<typeof signedIn>>
	let member: Awaited<ReturnType<typeof signedIn>>
	let operationId: string
	let otherOperationId: string
	const service = createLayerImportService({
		fetcher: createSafeFetcher((ip) => ip === '127.0.0.1'),
		layersDir: join(tmpdir(), `stage-features-layers-${crypto.randomUUID()}`),
		workRoot: join(tmpdir(), `stage-features-jobs-${crypto.randomUUID()}`),
	})
	const app = new Hono().route('/api/layer-import', createLayerImportRoutes(service))

	function features(cookie: string, body: Record<string, unknown>) {
		return app.request('/api/layer-import/features', {
			method: 'POST',
			headers: { cookie, 'content-type': 'application/json' },
			body: JSON.stringify({ operationId, ...body }),
		})
	}

	function upload(fileName: string, data: Uint8Array) {
		return service.summarizeUpload({ operationId, userId: admin.id, fileName, data })
	}

	beforeAll(async () => {
		work = await mkdtemp(join(tmpdir(), 'stage-features-test-'))
		remote = http.createServer((req, res) => {
			res.writeHead(200, { 'content-type': 'application/json' })
			res.end(req.url === '/stations.geojson' ? stations(457) : '{}')
		})
		await new Promise<void>((resolve) => remote.listen(0, '127.0.0.1', resolve))
		remoteBase = `http://127.0.0.1:${(remote.address() as AddressInfo).port}`

		admin = await signedIn('Admin')
		editor = await signedIn('Editor')
		member = await signedIn('Member')
		const org = await createCaller(admin.ctx).organization.create({
			name: 'Stage Features Org',
			tag: `SF-${crypto.randomUUID()}`,
		})
		const create = (name: string) =>
			createCaller(admin.ctx).operation.create({
				name,
				owningOrganizationId: org.id,
				type: 'REAL',
			})
		operationId = (await create('Lyon')).id
		otherOperationId = (await create('Autre')).id
		for (const [user, role] of [
			[editor, 'EDITOR'],
			[member, 'MEMBER'],
		] as const) {
			await db
				.insert(operationMembers)
				.values({ id: generateId(), operationId, userId: user.id, role, organizationId: null })
		}
	}, 120_000)

	afterAll(async () => {
		await service.dispose()
		await new Promise((resolve) => {
			remote.closeAllConnections()
			remote.close(resolve)
		})
		await rm(work, { recursive: true, force: true })
		await pool.end()
	})

	it('names 457 POI read from an address after their `nom` attribute', async () => {
		const { stageId, summary } = await service.summarizeUrl({
			operationId,
			userId: admin.id,
			source: { url: `${remoteBase}/stations.geojson`, format: 'geojson' },
		})
		expect(summary.validCount).toBe(457)
		const response = await features(admin.cookie, { stageId })
		expect(response.status).toBe(200)
		const body = (await response.json()) as { type: string; features: Feature[] }
		expect(body.type).toBe('FeatureCollection')
		expect(body.features).toHaveLength(457)
		expect(body.features[12]?.properties).toMatchObject({ name: 'Station 12', capacite: '12' })
	}, 120_000)

	it('reads a GeoPackage and a zipped shapefile in Lambert 93 in WGS84, a part per polygon', async () => {
		const geojson = join(work, 'parcelles.geojson')
		await writeFile(geojson, lambert93Parcels())
		ogr(['-f', 'GPKG', join(work, 'parcelles.gpkg'), geojson])
		const shp = join(work, 'shp')
		ogr(['-f', 'ESRI Shapefile', shp, geojson, '-nlt', 'MULTIPOLYGON', '-where', "nom='Parcelles'"])
		const members = await Promise.all(
			(await readdir(shp)).map(async (name) => ({ name, data: await readFile(join(shp, name)) })),
		)
		const sources = [
			['parcelles.gpkg', await readFile(join(work, 'parcelles.gpkg'))],
			['parcelles.zip', storedZip(members)],
		] as const
		const polygonsBySource: number[] = []
		for (const [fileName, data] of sources) {
			const { stageId } = await upload(fileName, data)
			const body = (await (await features(admin.cookie, { stageId })).json()) as {
				features: Feature[]
			}
			expectAroundParis(body.features)
			polygonsBySource.push(body.features.filter((f) => f.geometry.type === 'Polygon').length)
		}
		expect(polygonsBySource).toEqual([2, 2])
	}, 120_000)

	it('keeps the Périmètre objects only when asked, and refuses above 2 000', async () => {
		const { stageId, summary } = await upload(
			'stations.geojson',
			new TextEncoder().encode(stations(4030, 40)),
		)
		expect(summary.asLinkedLayer).toBe(true)
		// No Périmètre yet: the option cannot apply.
		expect((await features(admin.cookie, { stageId, perimeterOnly: true })).status).toBe(422)

		await db
			.update(operations)
			.set({ perimeterWest: 4.7, perimeterSouth: 45.7, perimeterEast: 4.9, perimeterNorth: 45.8 })
			.where(eq(operations.id, operationId))
		const tooMany = await features(admin.cookie, { stageId })
		expect(tooMany.status).toBe(413)
		expect(await tooMany.json()).toMatchObject({ error: 'too-large', validCount: 4030 })

		const trimmed = await features(admin.cookie, { stageId, perimeterOnly: true })
		expect(trimmed.status).toBe(200)
		expect(((await trimmed.json()) as { features: Feature[] }).features).toHaveLength(40)
	}, 120_000)

	it('refuses a Membre, another person, another Operation and an unknown reading', async () => {
		const { stageId } = await upload('few.geojson', new TextEncoder().encode(stations(3)))
		expect((await features(member.cookie, { stageId })).status).toBe(403)
		expect((await features(editor.cookie, { stageId })).status).toBe(410)
		expect((await features(admin.cookie, { stageId, operationId: otherOperationId })).status).toBe(
			410,
		)
		expect((await features(admin.cookie, { stageId: crypto.randomUUID() })).status).toBe(410)
		expect((await features('', { stageId })).status).toBe(401)
	}, 120_000)

	it('leaves the reading in place: an import as a Calque still works after', async () => {
		const { stageId } = await upload('back.geojson', new TextEncoder().encode(stations(5)))
		expect((await features(admin.cookie, { stageId })).status).toBe(200)
		const result = await service.commit({
			stageId,
			operationId,
			userId: admin.id,
			target: { name: 'Stations' },
			perimeterOnly: false,
		})
		expect(result).toMatchObject({ kind: 'features', created: 5 })
	}, 120_000)
})
