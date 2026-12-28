import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { auth, db, eq, layerFeatures, layerLinks, layers, organizations, pool } from '@faufil/db'
import { TRIAL_MAX_STORAGE_BYTES, generateId } from '@faufil/domain'
import { organizationStorageUsage } from '@faufil/shared'
import { type Context, appRouter, createCallerFactory } from '@faufil/shared'
import { Hono } from 'hono'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { convertToPmtiles } from './gdal'
import { createLayerImportRoutes } from './routes'
import { createLayerImportService } from './service'
import { createSafeFetcher } from './ssrf'

// A vector PMTiles by address (the Arcep coverage of the layer catalog) is
// checked and copied as is into a Calque lié, against a real GDAL (to build the
// test files) and a fake remote server.
const hasGdal = spawnSync('ogr2ogr', ['--version']).status === 0
if (!hasGdal && process.env.CI) throw new Error('GDAL (ogr2ogr) is required for these tests')

const createCaller = createCallerFactory(appRouter)

function coverageGeoJson(count: number) {
	return JSON.stringify({
		type: 'FeatureCollection',
		features: Array.from({ length: count }, (_, i) => ({
			type: 'Feature',
			properties: { niveau: i % 3 },
			geometry: {
				type: 'Polygon',
				coordinates: [
					[
						[2 + i / 100, 48],
						[2.01 + i / 100, 48],
						[2.01 + i / 100, 48.01],
						[2 + i / 100, 48.01],
						[2 + i / 100, 48],
					],
				],
			},
		})),
	})
}

describe.skipIf(!hasGdal)('PMTiles import by address', () => {
	let work: string
	let remote: http.Server
	let base: string
	// Path on the fake server → bytes it answers.
	const files = new Map<string, Buffer>()
	let userId: string
	let operationId: string
	let organizationId: string
	let cookie: string
	let service: ReturnType<typeof createLayerImportService>

	async function buildPmtiles(name: string, count: number): Promise<Buffer> {
		const directory = await mkdtemp(join(work, 'fixture-'))
		const source = join(directory, 'couverture.geojson')
		await writeFile(source, coverageGeoJson(count))
		const destination = join(directory, `${name}.pmtiles`)
		await convertToPmtiles('geojson', source, ['couverture'], destination)
		return readFile(destination)
	}

	beforeAll(async () => {
		work = await mkdtemp(join(tmpdir(), 'pmtiles-import-test-'))
		await mkdir(join(work, 'jobs'), { recursive: true })
		service = createLayerImportService({
			fetcher: createSafeFetcher((ip) => ip === '127.0.0.1'),
			layersDir: join(work, 'layers'),
			workRoot: join(work, 'jobs'),
		})
		const vector = await buildPmtiles('orange', 20)
		files.set('/orange.pmtiles', vector)
		// The same archive announcing PNG tiles (tile type 2 at byte 99).
		const raster = Buffer.from(vector)
		raster.writeUInt8(2, 99)
		files.set('/raster.pmtiles', raster)
		files.set('/not.pmtiles', Buffer.from(coverageGeoJson(3)))

		remote = http.createServer((req, res) => {
			const body = files.get(req.url ?? '')
			res.writeHead(body ? 200 : 404, { 'content-type': 'application/octet-stream' })
			res.end(body)
		})
		await new Promise<void>((resolve) => remote.listen(0, '127.0.0.1', resolve))
		base = `http://127.0.0.1:${(remote.address() as AddressInfo).port}`

		const email = `pmtiles-import-${crypto.randomUUID()}@example.test`
		const password = 'correct-horse-battery-staple'
		const signUp = await auth.api.signUpEmail({ body: { email, password, name: 'Pmtiles Import' } })
		userId = signUp.user.id
		const signIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true })
		cookie = (signIn.headers.get('set-cookie') ?? '').split(';')[0] as string
		const session = await auth.api.getSession({ headers: new Headers({ cookie }) })
		const ctx = { session } as Context
		const org = await createCaller(ctx).organization.create({
			name: 'Pmtiles Import Org',
			tag: `PI-${crypto.randomUUID()}`,
		})
		const operation = await createCaller(ctx).operation.create({
			name: 'Pmtiles Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		operationId = operation.id
		organizationId = org.id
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

	const summarize = (path: string, layer = 'couverture') =>
		service.summarizeUrl({
			operationId,
			userId,
			source: { url: `${base}${path}`, format: 'pmtiles', layer },
		})

	async function waitReady(layerId: string) {
		await service.idle()
		const [link] = await db.select().from(layerLinks).where(eq(layerLinks.layerId, layerId))
		return link
	}

	it('copies the file into a Calque lié, serves its tiles and refreshes it from its address', async () => {
		const { stageId, summary } = await summarize('/orange.pmtiles')
		expect(summary).toMatchObject({
			format: 'pmtiles',
			featureCount: 0,
			asLinkedLayer: true,
			inPerimeterCount: null,
			sizeBytes: files.get('/orange.pmtiles')?.byteLength,
		})
		expect(summary.layerNames).toContain('couverture')
		const [west, south] = summary.extent as number[]
		expect(west).toBeCloseTo(2, 1)
		expect(south).toBeCloseTo(48, 1)

		const created = await service.commit({
			stageId,
			operationId,
			userId,
			target: { name: 'Couverture Orange' },
			perimeterOnly: true,
		})
		expect(created).toMatchObject({ kind: 'linked', status: 'running' })
		const ready = await waitReady(created.layerId)
		expect(ready).toMatchObject({
			status: 'ready',
			sourceFormat: 'pmtiles',
			featureCount: 0,
			numberSteps: null,
			perimeterOnly: false,
			sizeBytes: files.get('/orange.pmtiles')?.byteLength,
		})
		expect(ready?.sourceOptions).toMatchObject({ layer: 'couverture' })
		const stored = join(work, 'layers', ready?.fileRef as string)
		expect((await readFile(stored)).equals(files.get('/orange.pmtiles') as Buffer)).toBe(true)
		expect(
			await db.select().from(layerFeatures).where(eq(layerFeatures.layerId, created.layerId)),
		).toHaveLength(0)

		// GDAL reads the tiles of the stored file; the map reads it through Range requests.
		const read = spawnSync('ogrinfo', ['-ro', '-so', stored, 'couverture'], { encoding: 'utf8' })
		expect(read.stdout).toMatch(/Feature Count: [1-9]/)
		const app = new Hono().route('/api/layer-import', createLayerImportRoutes(service))
		const head = await app.request(`/api/layer-import/files/${created.layerId}`, {
			headers: { cookie, range: 'bytes=0-6' },
		})
		expect(head.status).toBe(206)
		expect(await head.text()).toBe('PMTiles')

		files.set('/orange.pmtiles', await buildPmtiles('orange-2', 40))
		await service.refresh({ layerId: created.layerId, operationId, userId })
		const refreshed = await waitReady(created.layerId)
		expect(refreshed).toMatchObject({ status: 'ready', featureCount: 0, numberSteps: null })
		expect(refreshed?.fileRef).not.toBe(ready?.fileRef)
		expect(refreshed?.sizeBytes).toBe(files.get('/orange.pmtiles')?.byteLength)
		expect(await readdir(join(work, 'layers'))).toEqual([refreshed?.fileRef])
	}, 120_000)

	it('refuses a file that is not a PMTiles, a PMTiles of images and an absent layer, leaving nothing on disk', async () => {
		const layersBefore = await readdir(join(work, 'layers')).catch(() => [])
		for (const [path, layer] of [
			['/not.pmtiles', 'couverture'],
			['/raster.pmtiles', 'couverture'],
			['/orange.pmtiles', 'absente'],
		] as const) {
			await expect(summarize(path, layer)).rejects.toMatchObject({ code: 'unreadable' })
		}
		expect(await readdir(join(work, 'jobs'))).toEqual([])
		expect(await readdir(join(work, 'layers')).catch(() => [])).toEqual(layersBefore)
	})

	it('refuses a private address, as for the other formats', async () => {
		const guarded = createLayerImportService({
			layersDir: join(work, 'layers'),
			workRoot: join(work, 'jobs'),
		})
		try {
			await expect(
				guarded.summarizeUrl({
					operationId,
					userId,
					source: { url: `${base}/orange.pmtiles`, format: 'pmtiles', layer: 'couverture' },
				}),
			).rejects.toMatchObject({ code: 'address-refused' })
		} finally {
			await guarded.dispose()
		}
	})

	it('counts against the trial storage, as the other imports do', async () => {
		const [before] = await db
			.select({ tier: organizations.tier })
			.from(organizations)
			.where(eq(organizations.id, organizationId))
		await db
			.update(organizations)
			.set({ tier: 'TRIAL' })
			.where(eq(organizations.id, organizationId))
		const used = (await organizationStorageUsage(organizationId)).totalBytes
		const fillerId = generateId()
		await db.insert(layers).values({ id: fillerId, operationId, name: 'Remplissage' })
		// Less room left than the file weighs.
		const size = files.get('/orange.pmtiles')?.byteLength ?? 0
		await db.insert(layerLinks).values({
			layerId: fillerId,
			operationId,
			sourceKind: 'file',
			sourceFormat: 'geojson',
			sizeBytes: TRIAL_MAX_STORAGE_BYTES - used - (size - 1),
			status: 'ready',
		})
		try {
			await expect(summarize('/orange.pmtiles')).rejects.toMatchObject({ code: 'storage-limit' })
			expect(await readdir(join(work, 'jobs'))).toEqual([])
		} finally {
			await db.delete(layers).where(eq(layers.id, fillerId))
			await db
				.update(organizations)
				.set({ tier: before?.tier ?? 'FREE' })
				.where(eq(organizations.id, organizationId))
		}
	})
})
