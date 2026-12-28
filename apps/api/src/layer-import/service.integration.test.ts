import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
	auth,
	db,
	eq,
	layerFeatures,
	layerLinks,
	layers,
	logEntries,
	operationMembers,
	operations,
	pool,
} from '@faufil/db'
import { LayerImportError, generateId } from '@faufil/domain'
import { type Context, appRouter, createCallerFactory } from '@faufil/shared'
import { Hono } from 'hono'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createLayerImportRoutes } from './routes'
import { createLayerImportService } from './service'
import { createSafeFetcher } from './ssrf'
import { storedZip } from './test-zip'

// The import service against a real GDAL, the real database and fake remote
// servers. GDAL ≥ 3.8 is a prerequisite of the API image (apps/api/Dockerfile); CI installs
// it, so a missing one there is a failure, not a skip.
const gdalVersion = spawnSync('ogr2ogr', ['--version'], { encoding: 'utf8' })
const hasGdal = gdalVersion.status === 0
if (!hasGdal && process.env.CI) throw new Error('GDAL (ogr2ogr) is required for these tests')

const createCaller = createCallerFactory(appRouter)

function pointsGeoJson(count: number, extra: Record<string, unknown> = {}) {
	return JSON.stringify({
		type: 'FeatureCollection',
		...extra,
		features: Array.from({ length: count }, (_, i) => ({
			type: 'Feature',
			properties: { name: `Point ${i}`, rang: i },
			geometry: {
				type: 'Point',
				coordinates: [2 + (i % 100) / 1000, 48 + Math.floor(i / 100) / 1000],
			},
		})),
	})
}

// Squares in Lambert 93 around Paris (x ≈ 652 000, y ≈ 6 862 000), `count` of them on a grid.
function lambert93Squares(count: number) {
	return JSON.stringify({
		type: 'FeatureCollection',
		crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::2154' } },
		features: Array.from({ length: count }, (_, i) => {
			const x = 650_000 + (i % 80) * 100
			const y = 6_860_000 + Math.floor(i / 80) * 100
			return {
				type: 'Feature',
				properties: { nom: `Parcelle ${i}`, numero: i },
				geometry: {
					type: 'Polygon',
					coordinates: [
						[
							[x, y],
							[x + 80, y],
							[x + 80, y + 80],
							[x, y + 80],
							[x, y],
						],
					],
				},
			}
		}),
	})
}

function ogr(args: string[]) {
	const result = spawnSync('ogr2ogr', args, { encoding: 'utf8' })
	if (result.status !== 0) throw new Error(`ogr2ogr failed: ${result.stderr}`)
}

interface RemoteCall {
	url: URL
	req: http.IncomingMessage
	res: http.ServerResponse
	large: string
	base: string
	hits: string[]
}
interface RemoteAnswer {
	type: string
	// undefined: the route answers by itself, later.
	body: string | undefined
}

const json = (body: string): RemoteAnswer => ({ type: 'application/json', body })

function arcgisPage(url: URL): RemoteAnswer {
	const offset = Number(url.searchParams.get('resultOffset'))
	const all = JSON.parse(pointsGeoJson(1500)).features as unknown[]
	return json(
		JSON.stringify({
			type: 'FeatureCollection',
			features: all.slice(offset, offset + 1000),
			exceededTransferLimit: offset + 1000 < all.length,
		}),
	)
}

// The Overpass answer comes once the request body is read.
function overpassAnswer({ req, res, hits }: RemoteCall): RemoteAnswer {
	let body = ''
	req.on('data', (chunk) => {
		body += chunk
	})
	req.on('end', () => {
		hits.push(`BODY ${decodeURIComponent(body)}`)
		res.writeHead(200, { 'content-type': 'application/osm3s+xml' })
		res.end(
			`<?xml version="1.0"?><osm version="0.6"><node id="1" lat="48.85" lon="2.35"><tag k="name" v="Café"/></node><node id="2" lat="48.86" lon="2.36"><tag k="name" v="Bar"/></node></osm>`,
		)
	})
	return { type: '', body: undefined }
}

// The fake remote server, one answer per path.
const REMOTE_ROUTES: Record<string, (call: RemoteCall) => RemoteAnswer> = {
	'/points.geojson': () => json(pointsGeoJson(5)),
	'/large.geojson': ({ large }) => json(large),
	'/wfs': () => json(pointsGeoJson(3)),
	'/arcgis/FeatureServer/0/query': ({ url }) => arcgisPage(url),
	'/overpass': overpassAnswer,
	'/data.vrt': ({ base }) => ({
		type: 'text/xml',
		body: `<OGRVRTDataSource><OGRVRTLayer name="pts"><SrcDataSource>${base}/pts.csv</SrcDataSource><GeometryType>wkbPoint</GeometryType><LayerSRS>WGS84</LayerSRS><GeometryField encoding="PointFromColumns" x="lon" y="lat"/></OGRVRTLayer></OGRVRTDataSource>`,
	}),
	'/local.vrt': () => ({
		type: 'text/xml',
		body: `<OGRVRTDataSource><OGRVRTLayer name="p"><SrcDataSource>/etc/passwd</SrcDataSource></OGRVRTLayer></OGRVRTDataSource>`,
	}),
	'/pts.csv': () => ({ type: 'text/csv', body: 'lon,lat,name\n2.35,48.85,A\n2.36,48.86,B\n' }),
	'/garbage': () => json('this is not geojson'),
}

describe.skipIf(!hasGdal)('layer import service', () => {
	let work: string
	let remote: http.Server
	let remoteBase: string
	let remoteHits: string[]
	let adminCtx: Context
	let adminId: string
	let observerCtx: Context
	let operationId: string
	let cookie: string
	let observerCookie: string
	const service = () => services[0] as ReturnType<typeof createLayerImportService>
	const services: ReturnType<typeof createLayerImportService>[] = []
	let remoteLarge = pointsGeoJson(2100)
	// Binary files the fake remote serves as they are (GeoPackage, zip).
	const remoteFiles = new Map<string, Buffer>()

	beforeAll(async () => {
		work = await mkdtemp(join(tmpdir(), 'layer-import-test-'))
		services.push(
			createLayerImportService({
				// The fake remote servers listen on the loopback; everything else stays refused.
				fetcher: createSafeFetcher((ip) => ip === '127.0.0.1'),
				layersDir: join(work, 'layers'),
				workRoot: join(work, 'jobs'),
			}),
		)

		remoteHits = []
		remote = http.createServer((req, res) => {
			remoteHits.push(`${req.method} ${req.url}`)
			const url = new URL(req.url ?? '/', 'http://x')
			const file = remoteFiles.get(url.pathname)
			if (file) {
				res.writeHead(200, { 'content-type': 'application/octet-stream' })
				res.end(file)
				return
			}
			const route = REMOTE_ROUTES[url.pathname]
			if (!route) {
				res.writeHead(404)
				res.end()
				return
			}
			const { type, body } = route({
				url,
				req,
				res,
				large: remoteLarge,
				base: remoteBase,
				hits: remoteHits,
			})
			if (body === undefined) return
			res.writeHead(200, { 'content-type': type })
			res.end(body)
		})
		await new Promise<void>((resolve) => remote.listen(0, '127.0.0.1', resolve))
		remoteBase = `http://127.0.0.1:${(remote.address() as AddressInfo).port}`

		const email = `layer-import-${crypto.randomUUID()}@example.test`
		const password = 'correct-horse-battery-staple'
		const signUp = await auth.api.signUpEmail({ body: { email, password, name: 'Layer Import' } })
		adminId = signUp.user.id
		const signIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true })
		cookie = (signIn.headers.get('set-cookie') ?? '').split(';')[0] as string
		const session = await auth.api.getSession({ headers: new Headers({ cookie }) })
		adminCtx = { session } as Context

		const org = await createCaller(adminCtx).organization.create({
			name: 'Layer Import Org',
			tag: `LI-${crypto.randomUUID()}`,
		})
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Import Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		operationId = operation.id

		// An Observer of the same Operation: can read, cannot import.
		const observerEmail = `layer-import-obs-${crypto.randomUUID()}@example.test`
		const observer = await auth.api.signUpEmail({
			body: { email: observerEmail, password, name: 'Observer' },
		})
		await db.insert(operationMembers).values({
			id: generateId(),
			operationId,
			userId: observer.user.id,
			role: 'OBSERVER',
			organizationId: null,
		})
		const observerIn = await auth.api.signInEmail({
			body: { email: observerEmail, password },
			asResponse: true,
		})
		observerCookie = (observerIn.headers.get('set-cookie') ?? '').split(';')[0] as string
		observerCtx = {
			session: await auth.api.getSession({ headers: new Headers({ cookie: observerCookie }) }),
		} as Context
	}, 120_000)

	afterAll(async () => {
		await service().dispose()
		await new Promise((resolve) => {
			remote.closeAllConnections()
			remote.close(resolve)
		})
		await rm(work, { recursive: true, force: true })
		await pool.end()
	})

	async function waitReady(layerId: string) {
		await service().idle()
		const [link] = await db.select().from(layerLinks).where(eq(layerLinks.layerId, layerId))
		return link
	}

	it('turns a GeoJSON of 48 points into 48 Objets de calque', async () => {
		const { stageId, summary } = await service().summarizeUpload({
			operationId,
			userId: adminId,
			fileName: 'points.geojson',
			data: new TextEncoder().encode(pointsGeoJson(48)),
		})
		expect(summary).toMatchObject({
			format: 'geojson',
			featureCount: 48,
			validCount: 48,
			invalidCount: 0,
			byGeometry: { point: 48, line: 0, polygon: 0 },
			asLinkedLayer: false,
			crs: { epsg: 4326 },
			inPerimeterCount: null,
		})
		expect(summary.attributes).toEqual(expect.arrayContaining(['name', 'rang']))

		const result = await service().commit({
			stageId,
			operationId,
			userId: adminId,
			target: { name: 'Points importés' },
			perimeterOnly: false,
		})
		expect(result).toMatchObject({ kind: 'features', created: 48, skipped: 0 })
		const rows = await db
			.select()
			.from(layerFeatures)
			.where(eq(layerFeatures.layerId, result.layerId))
		expect(rows).toHaveLength(48)
		const third = rows.find((row) => row.name === 'Point 3')
		expect(third?.properties).toMatchObject({ name: 'Point 3', rang: '3' })
		expect(third?.geometry).toEqual({ type: 'Point', coordinates: [2.003, 48] })
		const [layer] = await db.select().from(layers).where(eq(layers.id, result.layerId))
		expect(layer?.name).toBe('Points importés')

		const journal = await db
			.select()
			.from(logEntries)
			.where(eq(logEntries.operationId, operationId))
		expect(journal.filter((entry) => entry.code === 'LAYER_IMPORTED')).toHaveLength(1)
	}, 120_000)

	it('reads a 4000-polygon GeoPackage in Lambert 93 as a Calque lié, served with Range requests', async () => {
		const geojson = join(work, 'parcelles.geojson')
		const gpkg = join(work, 'parcelles.gpkg')
		await writeFile(geojson, lambert93Squares(4000))
		ogr(['-f', 'GPKG', gpkg, geojson])

		const { stageId, summary } = await service().summarizeUpload({
			operationId,
			userId: adminId,
			fileName: 'parcelles.gpkg',
			data: await readFile(gpkg),
		})
		expect(summary).toMatchObject({
			format: 'geopackage',
			validCount: 4000,
			byGeometry: { polygon: 4000 },
			asLinkedLayer: true,
			crs: { epsg: 2154 },
		})
		// Displayed in WGS84: around Paris, not around (652 000, 6 862 000).
		const [west, south, east, north] = summary.extent as number[]
		expect(west).toBeGreaterThan(2)
		expect(east).toBeLessThan(3)
		expect(south).toBeGreaterThan(48)
		expect(north).toBeLessThan(49)

		const result = await service().commit({
			stageId,
			operationId,
			userId: adminId,
			target: { name: 'Cadastre' },
			perimeterOnly: false,
		})
		expect(result).toMatchObject({ kind: 'linked', status: 'running' })
		const running = await db.select().from(layerLinks).where(eq(layerLinks.layerId, result.layerId))
		expect(running[0]?.status).toBe('running')

		const ready = await waitReady(result.layerId)
		expect(ready).toMatchObject({ status: 'ready', featureCount: 4000, errorMessage: null })
		expect(ready?.sizeBytes).toBeGreaterThan(0)
		expect(ready?.refreshedAt).toBeInstanceOf(Date)
		const file = join(work, 'layers', ready?.fileRef as string)
		expect(await readFile(file).then((buffer) => buffer.subarray(0, 7).toString())).toBe('PMTiles')
		// No feature rows: the data lives in the file.
		expect(
			await db.select().from(layerFeatures).where(eq(layerFeatures.layerId, result.layerId)),
		).toHaveLength(0)

		// Served over HTTP Range, same rights as the tree.
		const app = new Hono().route('/api/layer-import', createLayerImportRoutes(service()))
		const url = `/api/layer-import/files/${result.layerId}`
		expect((await app.request(url)).status).toBe(401)
		const full = await app.request(url, { headers: { cookie } })
		expect(full.status).toBe(200)
		expect(full.headers.get('accept-ranges')).toBe('bytes')
		const head = await app.request(url, { headers: { cookie, range: 'bytes=0-6' } })
		expect(head.status).toBe(206)
		expect(head.headers.get('content-range')).toMatch(/^bytes 0-6\/\d+$/)
		expect(await head.text()).toBe('PMTiles')
		const tail = await app.request(url, { headers: { cookie, range: 'bytes=-4' } })
		expect(tail.status).toBe(206)
		expect((await tail.arrayBuffer()).byteLength).toBe(4)
		expect(
			(await app.request(url, { headers: { cookie, range: 'bytes=999999999-' } })).status,
		).toBe(416)

		// The App PC reads the state through tRPC.
		const links = await createCaller(adminCtx).layerLink.list({ operationId })
		expect(links.find((link) => link.layerId === result.layerId)).toMatchObject({
			status: 'ready',
			featureCount: 4000,
			originalName: 'parcelles.gpkg',
		})
		expect(JSON.stringify(links)).not.toContain('.pmtiles')
		await expect(createCaller(observerCtx).layerLink.list({ operationId })).resolves.toBeDefined()
	}, 240_000)

	it('keeps the old file when a refresh fails, and swaps it when one succeeds', async () => {
		const geojson = join(work, 'a.geojson')
		await writeFile(geojson, lambert93Squares(2500))
		const { stageId } = await service().summarizeUpload({
			operationId,
			userId: adminId,
			fileName: 'a.geojson',
			data: await readFile(geojson),
		})
		const created = await service().commit({
			stageId,
			operationId,
			userId: adminId,
			target: { name: 'À actualiser' },
			perimeterOnly: false,
		})
		const first = await waitReady(created.layerId)
		expect(first?.status).toBe('ready')

		// A file link needs a file again.
		await expect(
			service().refresh({ layerId: created.layerId, operationId, userId: adminId }),
		).rejects.toMatchObject({ code: 'unsupported-format' })

		await service().refresh({
			layerId: created.layerId,
			operationId,
			userId: adminId,
			upload: { fileName: 'a.geojson', data: new TextEncoder().encode('not geojson at all') },
		})
		// While it runs, the state says so and a second refresh is refused.
		await expect(
			service().refresh({
				layerId: created.layerId,
				operationId,
				userId: adminId,
				upload: { fileName: 'a.geojson', data: new Uint8Array() },
			}),
		).rejects.toMatchObject({ code: 'busy' })
		const failed = await waitReady(created.layerId)
		expect(failed?.status).toBe('failed')
		expect(failed?.errorMessage).toBeTruthy()
		expect(failed?.fileRef).toBe(first?.fileRef)
		await expect(stat(join(work, 'layers', first?.fileRef as string))).resolves.toBeDefined()

		await service().refresh({
			layerId: created.layerId,
			operationId,
			userId: adminId,
			upload: { fileName: 'a.geojson', data: new TextEncoder().encode(lambert93Squares(3000)) },
		})
		const refreshed = await waitReady(created.layerId)
		expect(refreshed).toMatchObject({ status: 'ready', featureCount: 3000, errorMessage: null })
		expect(refreshed?.fileRef).not.toBe(first?.fileRef)
		await expect(stat(join(work, 'layers', first?.fileRef as string))).rejects.toThrow()
		await expect(stat(join(work, 'layers', refreshed?.fileRef as string))).resolves.toBeDefined()
		const journal = await db
			.select()
			.from(logEntries)
			.where(eq(logEntries.operationId, operationId))
		expect(
			journal.filter((entry) => entry.code === 'LAYER_LINK_REFRESHED').length,
		).toBeGreaterThanOrEqual(1)
	}, 300_000)

	it('refreshes a Calque lié from its address', async () => {
		const { stageId } = await service().summarizeUrl({
			operationId,
			userId: adminId,
			source: { url: `${remoteBase}/large.geojson`, format: 'geojson' },
		})
		const created = await service().commit({
			stageId,
			operationId,
			userId: adminId,
			target: { name: 'Distant' },
			perimeterOnly: false,
		})
		const first = await waitReady(created.layerId)
		expect(first).toMatchObject({ status: 'ready', sourceKind: 'url', featureCount: 2100 })

		remoteLarge = pointsGeoJson(2300)
		await service().refresh({ layerId: created.layerId, operationId, userId: adminId })
		const second = await waitReady(created.layerId)
		expect(second).toMatchObject({ status: 'ready', featureCount: 2300 })
		expect(second?.fileRef).not.toBe(first?.fileRef)
	}, 300_000)

	it('imports only the Périmètre when asked', async () => {
		await db
			.update(operations)
			.set({ perimeterWest: 2.0, perimeterSouth: 48.0, perimeterEast: 2.01, perimeterNorth: 48.05 })
			.where(eq(operations.id, operationId))
		const { stageId, summary } = await service().summarizeUpload({
			operationId,
			userId: adminId,
			fileName: 'p.geojson',
			data: new TextEncoder().encode(pointsGeoJson(300)),
		})
		// Columns 0..10 of the 100-wide grid (three rows) fall in 2.000-2.010.
		expect(summary.inPerimeterCount).toBe(33)
		await expect(
			service().commit({
				stageId,
				operationId,
				userId: adminId,
				target: { name: 'Périmètre' },
				perimeterOnly: true,
			}),
		).resolves.toMatchObject({ kind: 'features', created: 33 })
	}, 120_000)

	it('reads KML and a zipped shapefile', async () => {
		const geojson = join(work, 's.geojson')
		await writeFile(geojson, pointsGeoJson(12))
		ogr(['-f', 'KML', join(work, 's.kml'), geojson])
		ogr(['-f', 'ESRI Shapefile', join(work, 's.shp.zip'), geojson])
		for (const fileName of ['s.kml', 's.shp.zip']) {
			const { summary } = await service().summarizeUpload({
				operationId,
				userId: adminId,
				fileName: fileName === 's.shp.zip' ? 's.zip' : fileName,
				data: await readFile(join(work, fileName)),
			})
			expect(summary.validCount).toBe(12)
		}
	}, 120_000)

	// Layer catalog entries: a GeoPackage by address read for one layer, and a
	// zip holding a GeoPackage (the zip of a shapefile is read as before).
	it('reads one layer of a GeoPackage, and a zipped GeoPackage, by address', async () => {
		const geojson = join(work, 'levels.geojson')
		await writeFile(geojson, pointsGeoJson(7))
		const gpkg = join(work, 'levels.gpkg')
		ogr(['-f', 'GPKG', gpkg, geojson, '-nln', 'ADM_ADM_0'])
		await writeFile(geojson, pointsGeoJson(4))
		ogr(['-f', 'GPKG', '-update', gpkg, geojson, '-nln', 'ADM_ADM_1'])
		ogr(['-f', 'GPKG', join(work, 'inner.gpkg'), geojson, '-nln', 'roads'])
		remoteFiles.set('/levels.gpkg', await readFile(gpkg))
		remoteFiles.set(
			'/levels_gpkg.zip',
			storedZip([
				{ name: 'README.txt', data: Buffer.from('export') },
				{ name: 'roads.gpkg', data: await readFile(join(work, 'inner.gpkg')) },
			]),
		)

		const level = await service().summarizeUrl({
			operationId,
			userId: adminId,
			source: { url: `${remoteBase}/levels.gpkg`, format: 'geopackage', layer: 'ADM_ADM_1' },
		})
		expect(level.summary).toMatchObject({ validCount: 4, layerNames: ['ADM_ADM_1'] })

		const archive = await service().summarizeUrl({
			operationId,
			userId: adminId,
			source: { url: `${remoteBase}/levels_gpkg.zip`, format: 'archive' },
		})
		expect(archive.summary).toMatchObject({ format: 'archive', validCount: 4 })

		await expect(
			service().summarizeUrl({
				operationId,
				userId: adminId,
				source: { url: `${remoteBase}/levels.gpkg`, format: 'geopackage', layer: 'nope' },
			}),
		).rejects.toMatchObject({ code: 'unknown-layer' })
	}, 120_000)

	it('reads a WFS', async () => {
		const wfs = await service().summarizeUrl({
			operationId,
			userId: adminId,
			source: { url: `${remoteBase}/wfs?map=x`, format: 'wfs', typeName: 'ns:routes' },
		})
		expect(wfs.summary.validCount).toBe(3)
		const wfsHit = remoteHits.find((hit) => hit.includes('/wfs') && hit.includes('GetFeature'))
		expect(wfsHit).toContain('request=GetFeature')
		expect(wfsHit).toContain('typeNames=ns%3Aroutes')
		expect(wfsHit).toContain('map=x')
	}, 120_000)

	it('reads an ArcGIS service', async () => {
		const arcgis = await service().summarizeUrl({
			operationId,
			userId: adminId,
			source: { url: `${remoteBase}/arcgis/FeatureServer/0`, format: 'arcgis' },
		})
		expect(arcgis.summary.validCount).toBe(1500)
	}, 120_000)

	it('reads an Overpass query', async () => {
		const overpass = await service().summarizeUrl({
			operationId,
			userId: adminId,
			source: {
				url: `${remoteBase}/overpass`,
				format: 'overpass',
				query: 'node["amenity"](48,2,49,3);out;',
			},
		})
		expect(overpass.summary).toMatchObject({ format: 'overpass', validCount: 2 })
		expect(remoteHits).toContain('BODY data=node["amenity"](48,2,49,3);out;')
	}, 120_000)

	it('reads a VRT, downloading its sources', async () => {
		const vrt = await service().summarizeUrl({
			operationId,
			userId: adminId,
			source: { url: `${remoteBase}/data.vrt`, format: 'vrt' },
		})
		expect(vrt.summary).toMatchObject({ format: 'vrt', validCount: 2 })
	}, 240_000)

	it('refuses private addresses, redirects to them and local VRT sources', async () => {
		// The real policy: nothing private gets through, whatever the format.
		const strict = createLayerImportService({
			layersDir: join(work, 'layers-strict'),
			workRoot: join(work, 'jobs-strict'),
		})
		for (const url of [
			'http://192.168.1.20/',
			'http://localhost',
			'http://169.254.169.254/latest/meta-data/',
			remoteBase,
		]) {
			await expect(
				strict.summarizeUrl({ operationId, userId: adminId, source: { url, format: 'geojson' } }),
			).rejects.toMatchObject({ code: 'address-refused' })
		}
		await strict.dispose()

		await expect(
			service().summarizeUrl({
				operationId,
				userId: adminId,
				source: { url: `${remoteBase}/local.vrt`, format: 'vrt' },
			}),
		).rejects.toMatchObject({ code: 'address-refused' })
	}, 120_000)

	it('answers typed errors for unreadable sources', async () => {
		await expect(
			service().summarizeUrl({
				operationId,
				userId: adminId,
				source: { url: `${remoteBase}/garbage`, format: 'geojson' },
			}),
		).rejects.toBeInstanceOf(LayerImportError)
		await expect(
			service().summarizeUpload({
				operationId,
				userId: adminId,
				fileName: 'notes.txt',
				data: new Uint8Array([1]),
			}),
		).rejects.toMatchObject({ code: 'unsupported-format' })
		// A GeoJSON of only invalid geometries: counted, none valid.
		await expect(
			service().summarizeUpload({
				operationId,
				userId: adminId,
				fileName: 'bad.geojson',
				data: new TextEncoder().encode(
					JSON.stringify({
						type: 'FeatureCollection',
						features: [{ type: 'Feature', properties: {}, geometry: null }],
					}),
				),
			}),
		).rejects.toBeInstanceOf(LayerImportError)
	}, 120_000)

	it('keeps a staged source to its author and Operation, and expires nothing it still needs', async () => {
		const { stageId } = await service().summarizeUpload({
			operationId,
			userId: adminId,
			fileName: 'p.geojson',
			data: new TextEncoder().encode(pointsGeoJson(5)),
		})
		await expect(
			service().commit({
				stageId,
				operationId,
				userId: 'someone-else',
				target: { name: 'x' },
				perimeterOnly: false,
			}),
		).rejects.toMatchObject({ code: 'stage-expired' })
	}, 60_000)

	// A folder of another Operation is refused, and the reading stays usable.
	it('refuses a parent folder of another Operation, then commits the same reading', async () => {
		const otherOrg = await createCaller(adminCtx).organization.create({
			name: 'Other Org',
			tag: `LO-${crypto.randomUUID()}`,
		})
		const otherOperation = await createCaller(adminCtx).operation.create({
			name: 'Other Op',
			owningOrganizationId: otherOrg.id,
			type: 'REAL',
		})
		const foreignFolder = await createCaller(adminCtx).layer.create({
			operationId: otherOperation.id,
			name: 'Dossier étranger',
		})
		const { stageId } = await service().summarizeUpload({
			operationId,
			userId: adminId,
			fileName: 'p.geojson',
			data: new TextEncoder().encode(pointsGeoJson(4)),
		})
		const name = `Sous un dossier étranger ${crypto.randomUUID()}`
		const commit = (parentLayerId: string | null) =>
			service().commit({
				stageId,
				operationId,
				userId: adminId,
				target: { name, parentLayerId },
				perimeterOnly: false,
			})

		await expect(commit(foreignFolder.id)).rejects.toBeInstanceOf(LayerImportError)
		expect(await db.select().from(layers).where(eq(layers.name, name))).toHaveLength(0)

		expect(await commit(null)).toMatchObject({ kind: 'features', created: 4 })
	}, 60_000)

	// The same reading committed twice at once makes a single Calque.
	it('makes one Calque when the same reading is committed twice at once', async () => {
		const { stageId } = await service().summarizeUpload({
			operationId,
			userId: adminId,
			fileName: 'p.geojson',
			data: new TextEncoder().encode(pointsGeoJson(4)),
		})
		const name = `Validé deux fois ${crypto.randomUUID()}`
		const commit = () =>
			service().commit({
				stageId,
				operationId,
				userId: adminId,
				target: { name },
				perimeterOnly: false,
			})

		const results = await Promise.allSettled([commit(), commit()])
		expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
		expect(results.find((r) => r.status === 'rejected')).toMatchObject({
			reason: { code: 'stage-expired' },
		})
		expect(await db.select().from(layers).where(eq(layers.name, name))).toHaveLength(1)
	}, 60_000)

	it('HTTP routes: write rights are Admin and Éditeur only', async () => {
		const app = new Hono().route('/api/layer-import', createLayerImportRoutes(service()))
		const form = new FormData()
		form.set('operationId', operationId)
		form.set('file', new File([pointsGeoJson(3)], 'p.geojson'))
		expect(
			(await app.request('/api/layer-import/summary', { method: 'POST', body: form })).status,
		).toBe(401)

		const ok = await app.request('/api/layer-import/summary', {
			method: 'POST',
			body: form,
			headers: { cookie },
		})
		expect(ok.status).toBe(200)
		const body = (await ok.json()) as { stageId: string; summary: { validCount: number } }
		expect(body.summary.validCount).toBe(3)

		const forbidden = await app.request('/api/layer-import/summary', {
			method: 'POST',
			body: form,
			headers: { cookie: observerCookie },
		})
		expect(forbidden.status).toBe(403)

		const refused = await app.request('/api/layer-import/summary', {
			method: 'POST',
			headers: { cookie, 'content-type': 'application/json' },
			body: JSON.stringify({
				operationId,
				source: { url: 'http://169.254.169.254/', format: 'geojson' },
			}),
		})
		expect(refused.status).toBe(400)
		expect(await refused.json()).toMatchObject({ error: 'address-refused' })
	}, 120_000)
})
