import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LayerImportError } from '@faufil/domain'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { inspectSource } from './gdal'
import { fetchUrlSource } from './source'
import { createSafeFetcher } from './ssrf'

// A VRT names files GDAL opens. Whatever its text, the VRT GDAL reads names only
// files this import downloaded, opened with the driver their extension says.
const hasGdal = spawnSync('ogrinfo', ['--version'], { encoding: 'utf8' }).status === 0
if (!hasGdal && process.env.CI) throw new Error('GDAL (ogrinfo) is required for these tests')

const POINTS_CSV = 'lon,lat,name\n2.35,48.85,A\n2.36,48.86,B\n'

describe('VRT by address', () => {
	let work = ''
	let witness = ''
	let base = ''
	let server: http.Server
	const routes = new Map<string, string | Buffer>()
	const fetcher = createSafeFetcher((ip) => ip === '127.0.0.1')

	beforeAll(async () => {
		work = await mkdtemp(join(tmpdir(), 'navis-vrt-'))
		// A file of the server the VRT must never get GDAL to open.
		witness = join(work, 'witness.csv')
		await writeFile(witness, 'secret\nTOPSECRET\n')
		server = http.createServer((req, res) => {
			const body = routes.get(new URL(req.url ?? '/', 'http://x').pathname)
			res.writeHead(body === undefined ? 404 : 200)
			res.end(body)
		})
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
		base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
		routes.set('/pts.csv', POINTS_CSV)
		routes.set(
			'/inner.csv',
			`<OGRVRTDataSource><OGRVRTLayer name="witness"><SrcDataSource>${witness}</SrcDataSource></OGRVRTLayer></OGRVRTDataSource>`,
		)
	})

	afterAll(async () => {
		await new Promise((resolve) => server.close(resolve))
		await rm(work, { recursive: true, force: true })
	})

	const pointsLayer = () =>
		`<OGRVRTLayer name="pts"><SrcDataSource>${base}/pts.csv</SrcDataSource><GeometryType>wkbPoint</GeometryType><LayerSRS>WGS84</LayerSRS><GeometryField encoding="PointFromColumns" x="lon" y="lat"/></OGRVRTLayer>`

	let jobs = 0
	async function fetchVrtBody(body: string) {
		routes.set('/source.vrt', body)
		const directory = await mkdtemp(join(work, `job-${jobs++}-`))
		const fetched = await fetchUrlSource(
			fetcher,
			{ url: `${base}/source.vrt`, format: 'vrt' },
			directory,
		)
		return { fetched, directory }
	}

	// Either refused, or a VRT whose sources are all this job's downloads and whose reading
	// never touches the witness file.
	async function expectNoLocalRead(body: string) {
		let result: Awaited<ReturnType<typeof fetchVrtBody>>
		try {
			result = await fetchVrtBody(body)
		} catch (error) {
			expect(error).toBeInstanceOf(LayerImportError)
			return
		}
		const written = await readFile(result.fetched.path, 'utf8')
		expect(written).not.toContain(witness)
		for (const [, source] of written.matchAll(/<SrcDataSource>([^<]*)<\/SrcDataSource>/g)) {
			expect(source).toMatch(new RegExp(`^(CSV|GeoJSON|GPKG):${result.directory}/vrt-source-\\d+/`))
		}
		if (!hasGdal) return
		const read = spawnSync('ogrinfo', ['-al', '-if', 'OGR_VRT', result.fetched.path], {
			encoding: 'utf8',
		})
		// Opened, the witness shows its line, or GDAL names it as the datasource it searched.
		const output = `${read.stdout}${read.stderr}`
		expect(output).not.toContain('TOPSECRET')
		expect(output).not.toContain(`datasource '${witness}'`)
		expect(output).not.toContain(`datasource \`${witness}'`)
	}

	it('reads a VRT of a remote CSV, from a VRT it wrote itself', async () => {
		const { fetched, directory } = await fetchVrtBody(
			`<?xml version="1.0"?>\n<!-- points -->\n<OGRVRTDataSource>\n  ${pointsLayer()}\n</OGRVRTDataSource>`,
		)
		const written = await readFile(fetched.path, 'utf8')
		expect(written).toBe(
			`<OGRVRTDataSource><OGRVRTLayer name="pts"><SrcDataSource>CSV:${directory}/vrt-source-0/pts.csv</SrcDataSource><GeometryType>wkbPoint</GeometryType><LayerSRS>WGS84</LayerSRS><GeometryField encoding="PointFromColumns" x="lon" y="lat"/></OGRVRTLayer></OGRVRTDataSource>\n`,
		)
		expect(fetched).toMatchObject({ format: 'vrt' })
		if (!hasGdal) return
		const [layer] = await inspectSource('vrt', fetched.path)
		expect(layer).toMatchObject({ name: 'pts', featureCount: 2, hasGeometry: true })
	})

	it.each([
		['a lowercase tag', (w: string) => `<srcdatasource>${w}</srcdatasource>`],
		['an uppercase tag', (w: string) => `<SRCDATASOURCE>${w}</SRCDATASOURCE>`],
		['a tag in a comment', (w: string) => `<!-- --><SrcDataSource><!-- -->${w}</SrcDataSource>`],
		['an entity', (w: string) => `<SrcDataSource>&#x2F;${w.slice(1)}</SrcDataSource>`],
		['a CDATA', (w: string) => `<SrcDataSource><![CDATA[${w}]]></SrcDataSource>`],
	])('never opens a local path named through %s', async (_label, source) => {
		await expectNoLocalRead(
			`<OGRVRTDataSource>${pointsLayer()}<OGRVRTLayer name="witness">${source(witness)}</OGRVRTLayer></OGRVRTDataSource>`,
		)
	})

	it('refuses a declared entity', async () => {
		await expect(
			fetchVrtBody(
				`<!DOCTYPE x [<!ENTITY w "${witness}">]><OGRVRTDataSource>${pointsLayer().replace(`${base}/pts.csv`, '&w;')}</OGRVRTDataSource>`,
			),
		).rejects.toMatchObject({ code: 'unsupported-format' })
	})

	it('reads a downloaded source with its own driver, not as another VRT', async () => {
		const body = `<OGRVRTDataSource><OGRVRTLayer name="inner"><SrcDataSource>${base}/inner.csv</SrcDataSource></OGRVRTLayer></OGRVRTDataSource>`
		await expectNoLocalRead(body)
		await expect(fetchVrtBody(body)).resolves.toBeDefined()
	})

	it('refuses SrcSQL, whose SQLite dialect opens other files', async () => {
		const promise = fetchVrtBody(
			`<OGRVRTDataSource><OGRVRTLayer name="pts"><SrcDataSource>${base}/pts.csv</SrcDataSource><SrcSQL dialect="SQLITE">SELECT * FROM pts</SrcSQL></OGRVRTLayer></OGRVRTDataSource>`,
		)
		await expect(promise).rejects.toMatchObject({
			code: 'unsupported-format',
			message: 'Élément « SrcSQL » refusé dans ce VRT.',
		})
	})

	it.each([
		[
			'OpenOptions',
			() =>
				pointsLayer().replace(
					'</OGRVRTLayer>',
					'<OpenOptions><OOI key="X">Y</OOI></OpenOptions></OGRVRTLayer>',
				),
		],
		['a union layer', () => `<OGRVRTUnionLayer name="u">${pointsLayer()}</OGRVRTUnionLayer>`],
		['a warped layer', () => `<OGRVRTWarpedLayer>${pointsLayer()}</OGRVRTWarpedLayer>`],
		[
			'an unknown attribute',
			() => pointsLayer().replace('<OGRVRTLayer name="pts">', '<OGRVRTLayer name="pts" x="1">'),
		],
	])('refuses %s', async (_label, layer) => {
		await expect(
			fetchVrtBody(`<OGRVRTDataSource>${layer()}</OGRVRTDataSource>`),
		).rejects.toMatchObject({ code: 'unsupported-format' })
	})

	it('refuses a KML source, whose driver cannot be forced', async () => {
		routes.set('/a.kml', '<kml/>')
		await expect(
			fetchVrtBody(
				`<OGRVRTDataSource><OGRVRTLayer name="a"><SrcDataSource>${base}/a.kml</SrcDataSource></OGRVRTLayer></OGRVRTDataSource>`,
			),
		).rejects.toMatchObject({ code: 'unsupported-format' })
	})

	it.each([
		['a PROJ grid file', (w: string) => `+proj=longlat +nadgrids=${w}`],
		['an absolute path', (w: string) => w],
		['a relative file name', () => 'srs.wkt'],
		['a relative PROJ grid file', () => '+proj=longlat +datum=WGS84 +nadgrids=w.wkt'],
		['a PROJ geoid grid', () => '+proj=longlat +datum=WGS84 +geoidgrids=egm96_15.gtx'],
		['a PROJ init file', () => '+init=epsg:4326'],
		[
			'a WKT grid extension',
			() => 'GEOGCS["NTF",DATUM["NTF"],EXTENSION["PROJ4_GRIDS","ntf_r93.gsb"]]',
		],
		['a PROJ triangulation file', () => '+proj=tinshift +file=witness.json'],
		['a PROJ deformation model', () => '+proj=defmodel +model=witness.json'],
		['a PROJ pipeline', () => '+proj=pipeline +step +proj=hgridshift +grids=w.gsb'],
		['an unknown PROJ key', () => '+proj=longlat +datum=WGS84 +foo=bar'],
		[
			'a WKT parameter file',
			() =>
				'BOUNDCRS[SOURCECRS[GEOGCRS["NTF",DATUM["NTF",ELLIPSOID["Clarke 1880",6378249.2,293.47]],CS[ellipsoidal,2],AXIS["lat",north],AXIS["lon",east],ANGLEUNIT["degree",0.0174532925199433]]],TARGETCRS[GEOGCRS["WGS 84",DATUM["WGS84",ELLIPSOID["WGS 84",6378137,298.257223563]],CS[ellipsoidal,2],AXIS["lat",north],AXIS["lon",east],ANGLEUNIT["degree",0.0174532925199433]]],ABRIDGEDTRANSFORMATION["t",METHOD["NTv2",ID["EPSG",9615]],PARAMETERFILE["Latitude and longitude difference file","witness.gsb"]]]',
		],
		['a plain WKT', () => 'GEOGCS["WGS 84",DATUM["WGS_1984"]]'],
		['an ESRI file reference', () => 'ESRI::srs.prj'],
	])('refuses a CRS given as %s', async (_label, crs) => {
		await expect(
			fetchVrtBody(
				`<OGRVRTDataSource>${pointsLayer().replace('WGS84', crs(witness))}</OGRVRTDataSource>`,
			),
		).rejects.toMatchObject({ code: 'unsupported-format' })
	})

	it.each([
		'EPSG:2154',
		'urn:ogc:def:crs:EPSG::4326',
		'IGNF:LAMB93',
		'+proj=longlat +datum=WGS84',
		'+proj=lcc +lat_1=49 +lat_2=44 +lat_0=46.5 +lon_0=3 +x_0=700000 +y_0=6600000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs',
	])('accepts the CRS %s', async (crs) => {
		await expect(
			fetchVrtBody(`<OGRVRTDataSource>${pointsLayer().replace('WGS84', crs)}</OGRVRTDataSource>`),
		).resolves.toBeDefined()
	})

	it.skipIf(!hasGdal)('reads a GeoPackage source through its own driver', async () => {
		const geojson = join(work, 'pts.geojson')
		await writeFile(
			geojson,
			JSON.stringify({
				type: 'FeatureCollection',
				features: [
					{
						type: 'Feature',
						properties: { n: 'A' },
						geometry: { type: 'Point', coordinates: [2.35, 48.85] },
					},
				],
			}),
		)
		const gpkg = join(work, 'pts.gpkg')
		const made = spawnSync('ogr2ogr', ['-f', 'GPKG', gpkg, geojson, '-nln', 'pts'], {
			encoding: 'utf8',
		})
		expect(made.status).toBe(0)
		routes.set('/pts.gpkg', await readFile(gpkg))
		const { fetched, directory } = await fetchVrtBody(
			`<OGRVRTDataSource><OGRVRTLayer name="pts"><SrcDataSource>${base}/pts.gpkg</SrcDataSource><SrcLayer>pts</SrcLayer></OGRVRTLayer></OGRVRTDataSource>`,
		)
		expect(await readFile(fetched.path, 'utf8')).toContain(
			`GPKG:${directory}/vrt-source-0/pts.gpkg`,
		)
		const [layer] = await inspectSource('vrt', fetched.path)
		expect(layer).toMatchObject({ name: 'pts', featureCount: 1, hasGeometry: true })
	})
})
