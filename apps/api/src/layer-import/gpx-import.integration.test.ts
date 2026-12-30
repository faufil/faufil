import { spawnSync } from 'node:child_process'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { auth, db, eq, layerFeatures, pool } from '@faufil/db'
import { LayerImportError } from '@faufil/domain'
import { type Context, appRouter, createCallerFactory } from '@faufil/shared'
import { Hono } from 'hono'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createLayerImportRoutes } from './routes'
import { createLayerImportService } from './service'
import { createSafeFetcher } from './ssrf'

// A GPX file from a watch or a hiking GPS, read by the real GDAL into the real database:
// waypoints become points, routes and tracks become lines, and no time of passage is kept.
const hasGdal = spawnSync('ogr2ogr', ['--version'], { encoding: 'utf8' }).status === 0
if (!hasGdal && process.env.CI) throw new Error('GDAL (ogr2ogr) is required for these tests')

const createCaller = createCallerFactory(appRouter)
const password = 'correct-horse-battery-staple'
const PASSAGE = '2026-07-14T06:12:00Z'

interface Feature {
	geometry: { type: string; coordinates: unknown }
	properties: Record<string, string>
}

function trackPoints(count: number, lat: number) {
	return Array.from(
		{ length: count },
		(_, i) =>
			`<trkpt lat="${lat + i / 100_000}" lon="${6.1 + i / 100_000}"><ele>${1200 + i}</ele><time>${PASSAGE}</time></trkpt>`,
	).join('')
}

// Three waypoints, one route, and a track of `segments` segments of `points` points each.
function gpx({ segments = 1, points = 3 } = {}) {
	const waypoints = ['Refuge', 'Col', 'Source']
		.map(
			(name, i) =>
				`<wpt lat="${45.1 + i / 100}" lon="${6.1 + i / 100}"><ele>1800</ele><time>${PASSAGE}</time><name>${name}</name><desc>Point ${i}</desc><sym>Flag</sym></wpt>`,
		)
		.join('')
	const route =
		'<rte><name>Itinéraire</name><rtept lat="45.3" lon="6.3"/><rtept lat="45.31" lon="6.31"/></rte>'
	const trackSegments = Array.from(
		{ length: segments },
		(_, s) => `<trkseg>${trackPoints(points, 45.2 + s / 10)}</trkseg>`,
	).join('')
	return new TextEncoder().encode(
		`<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1"><metadata><time>${PASSAGE}</time></metadata>${waypoints}${route}<trk><name>Boucle</name><desc>Sortie du matin</desc>${trackSegments}</trk></gpx>`,
	)
}

describe.skipIf(!hasGdal)('GPX import', () => {
	let remote: http.Server
	let remoteBase: string
	let userId: string
	let cookie: string
	let operationId: string
	const service = createLayerImportService({
		fetcher: createSafeFetcher((ip) => ip === '127.0.0.1'),
		layersDir: join(tmpdir(), `gpx-import-layers-${crypto.randomUUID()}`),
		workRoot: join(tmpdir(), `gpx-import-jobs-${crypto.randomUUID()}`),
	})
	const app = new Hono().route('/api/layer-import', createLayerImportRoutes(service))

	function upload(data: Uint8Array, fileName = 'sortie.gpx') {
		return service.summarizeUpload({ operationId, userId, fileName, data })
	}

	async function features(stageId: string): Promise<Feature[]> {
		const response = await app.request('/api/layer-import/features', {
			method: 'POST',
			headers: { cookie, 'content-type': 'application/json' },
			body: JSON.stringify({ operationId, stageId }),
		})
		expect(response.status).toBe(200)
		return ((await response.json()) as { features: Feature[] }).features
	}

	beforeAll(async () => {
		remote = http.createServer((_req, res) => {
			res.writeHead(200, { 'content-type': 'application/gpx+xml' })
			res.end(gpx())
		})
		await new Promise<void>((resolve) => remote.listen(0, '127.0.0.1', resolve))
		remoteBase = `http://127.0.0.1:${(remote.address() as AddressInfo).port}`

		const email = `gpx-import-${crypto.randomUUID()}@example.test`
		const signUp = await auth.api.signUpEmail({ body: { email, password, name: 'GPX' } })
		userId = signUp.user.id
		const signIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true })
		cookie = (signIn.headers.get('set-cookie') ?? '').split(';')[0] as string
		const ctx = { session: await auth.api.getSession({ headers: new Headers({ cookie }) }) }
		const caller = createCaller(ctx as Context)
		const org = await caller.organization.create({
			name: 'GPX Org',
			tag: `GPX-${crypto.randomUUID()}`,
		})
		operationId = (
			await caller.operation.create({ name: 'GPX', owningOrganizationId: org.id, type: 'REAL' })
		).id
	}, 120_000)

	afterAll(async () => {
		await service.dispose()
		await new Promise((resolve) => {
			remote.closeAllConnections()
			remote.close(resolve)
		})
		await pool.end()
	})

	it('gives a line per track and route, and a point per waypoint, with their names', async () => {
		const { stageId, summary } = await upload(gpx())
		expect(summary.format).toBe('gpx')
		expect(summary.byGeometry).toEqual({ point: 3, line: 2, polygon: 0 })
		expect(summary.layerNames).toEqual(['waypoints', 'routes', 'tracks'])
		const result = await service.commit({
			stageId,
			operationId,
			userId,
			target: { name: 'Sortie' },
			perimeterOnly: false,
		})
		if (result.kind !== 'features') throw new Error('expected Objets de calque')
		const rows = await db
			.select()
			.from(layerFeatures)
			.where(eq(layerFeatures.layerId, result.layerId))
		expect(rows.map((row) => row.name).sort()).toEqual([
			'Boucle',
			'Col',
			'Itinéraire',
			'Refuge',
			'Source',
		])
		expect(rows.find((row) => row.name === 'Refuge')?.properties).toEqual({
			name: 'Refuge',
			desc: 'Point 0',
		})
		expect(rows.find((row) => row.name === 'Boucle')?.properties).toMatchObject({
			desc: 'Sortie du matin',
		})
		// Neither the times of passage nor the altitude are stored, in any column.
		const stored = JSON.stringify(rows)
		expect(stored).not.toContain('2026-07-14')
		expect(stored).not.toContain('1800')
		for (const row of rows) expect(Object.keys(row.properties as object)).not.toContain('time')
	}, 120_000)

	it('splits a track at its breaks, and keeps a long one as a single object', async () => {
		const split = await features((await upload(gpx({ segments: 3 }))).stageId)
		const segments = split.filter((feature) => feature.properties.name === 'Boucle')
		expect(segments).toHaveLength(3)
		for (const segment of segments) {
			expect(segment.geometry.type).toBe('LineString')
			expect(segment.geometry.coordinates).toHaveLength(3)
		}

		const long = await upload(gpx({ points: 20_000 }))
		expect(long.summary.byGeometry.line).toBe(2)
		expect(long.summary.validCount).toBe(5)
		// More points than an Objet holds: thinned, from the first point to the last.
		const trace = (await features(long.stageId)).find((f) => f.properties.name === 'Boucle')
		const coordinates = trace?.geometry.coordinates as [number, number][]
		expect(coordinates.length).toBeLessThanOrEqual(5000)
		expect(coordinates[0]).toEqual([6.1, 45.2])
		expect(coordinates.at(-1)).toEqual([6.29999, 45.39999])
	}, 120_000)

	it('hands its three waypoints to the POI and Zones lot wizard as three points', async () => {
		const objects = await features((await upload(gpx())).stageId)
		const points = objects.filter((feature) => feature.geometry.type === 'Point')
		expect(points.map((point) => point.properties.name)).toEqual(['Refuge', 'Col', 'Source'])
		expect(points[1]?.geometry.coordinates).toEqual([6.11, 45.11])
		expect(objects.filter((f) => f.geometry.type !== 'Point')).toHaveLength(2)
	}, 120_000)

	it('reads a GPX by address', async () => {
		const { summary } = await service.summarizeUrl({
			operationId,
			userId,
			source: { url: `${remoteBase}/sortie.gpx`, format: 'gpx' },
		})
		expect(summary.validCount).toBe(5)
	}, 120_000)

	it('refuses a .gpx file that is not one as unreadable', async () => {
		const error = await upload(
			new TextEncoder().encode('{"type":"FeatureCollection","features":[]}'),
		).catch((e: unknown) => e)
		expect(error).toBeInstanceOf(LayerImportError)
		expect(error).toMatchObject({ code: 'unreadable' })
	}, 120_000)
})
