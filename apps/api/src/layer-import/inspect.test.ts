import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { guessFormatFromAddress, inspectAddress, resolveWfsSource } from './inspect'
import { createSafeFetcher } from './ssrf'
import { chooseWfsOutput, parseWfsCapabilities } from './wfs-capabilities'
import { WFS_1_0_CAPABILITIES, WFS_2_0_CAPABILITIES } from './wfs-fixtures'

// What an address says about itself.
describe('guessFormatFromAddress', () => {
	const guess = (address: string) => guessFormatFromAddress(new URL(address))

	it.each([
		['http://ws.carmencarto.fr/WFS/105/ONF_Forets', 'wfs'],
		['https://x.test/geoserver/ows?service=WFS&request=GetCapabilities', 'wfs'],
		['https://x.test/data/points.geojson', 'geojson'],
		['https://x.test/data/points.json?x=1', 'geojson'],
		['https://services.arcgis.com/abc/arcgis/rest/services/S/FeatureServer/0', 'arcgis'],
		['https://x.test/rest/services/S/MapServer/3', 'arcgis'],
		['https://overpass-api.de/api/interpreter', 'overpass'],
		['https://x.test/layers/a.vrt', 'vrt'],
		['https://x.test/traces/boucle.GPX', 'gpx'],
		['https://x.test/', null],
	] as const)('%s → %s', (address, expected) => {
		expect(guess(address)).toBe(expected)
	})
})

describe('parseWfsCapabilities', () => {
	it('reads a WFS 1.0.0 document: layers, titles and result formats as tags', () => {
		const capabilities = parseWfsCapabilities(WFS_1_0_CAPABILITIES)
		expect(capabilities?.version).toBe('1.0.0')
		expect(capabilities?.outputFormats).toEqual(['GML2', 'SHAPE', 'MIDMIF', 'KML'])
		expect(capabilities?.layers).toEqual([
			{ name: 'PRS_FR', title: 'Points de Rencontre des Secours', srs: [2154] },
			{ name: 'FOR_PUBL_FR', title: 'Forêts publiques & domaniales', srs: [2154] },
		])
	})

	it('reads a WFS 2.0.0 document with prefixed tags', () => {
		const capabilities = parseWfsCapabilities(WFS_2_0_CAPABILITIES)
		expect(capabilities?.version).toBe('2.0.0')
		expect(capabilities?.outputFormats).toEqual([
			'application/gml+xml; version=3.2',
			'application/json',
		])
		expect(capabilities?.layers.map((layer) => layer.name)).toEqual(['ns:points'])
	})

	it('refuses what is not a capabilities document', () => {
		expect(parseWfsCapabilities('<html><body>Welcome</body></html>')).toBeNull()
	})

	it('asks for GeoJSON when announced, GML when not, nothing when neither', () => {
		const v2 = parseWfsCapabilities(WFS_2_0_CAPABILITIES)
		const v1 = parseWfsCapabilities(WFS_1_0_CAPABILITIES)
		expect(v2 && chooseWfsOutput(v2)).toEqual({ outputFormat: 'application/json' })
		expect(v1 && chooseWfsOutput(v1)).toEqual({ outputFormat: 'GML2' })
		expect(
			chooseWfsOutput({ version: '2.0.0', layers: [], outputFormats: ['SHAPE-ZIP'] }),
		).toBeNull()
	})
})

// The fake server of the inspection tests: a WFS 1.0.0, a WFS 2.0, a plain page, and a failure.
function answerInspect(url: URL, res: http.ServerResponse) {
	const isCapabilities = url.searchParams.get('request') === 'GetCapabilities'
	const xml = (body: string) => {
		res.writeHead(200, { 'content-type': 'text/xml' })
		res.end(body)
	}
	if (url.pathname === '/wfs1' && isCapabilities) return xml(WFS_1_0_CAPABILITIES)
	if (url.pathname === '/plain' && isCapabilities) return xml('<html>hello</html>')
	if (url.pathname === '/wfs2') return xml(WFS_2_0_CAPABILITIES)
	res.writeHead(500)
	res.end()
}

describe('inspecting an address through a fake server', () => {
	let server: http.Server
	let base: string
	const hits: string[] = []
	const fetcher = createSafeFetcher((ip) => ip === '127.0.0.1')

	beforeAll(async () => {
		server = http.createServer((req, res) => {
			hits.push(req.url ?? '')
			answerInspect(new URL(req.url ?? '/', 'http://x'), res)
		})
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
		base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
	})

	afterAll(async () => {
		await new Promise((resolve) => {
			server.closeAllConnections()
			server.close(resolve)
		})
	})

	it('sets the format and lists the layers of a WFS pasted without parameters', async () => {
		const result = await inspectAddress(fetcher, `${base}/wfs1?map=/x.map`)
		expect(result.format).toBe('wfs')
		expect(result.layers).toEqual([
			{ name: 'PRS_FR', title: 'Points de Rencontre des Secours' },
			{ name: 'FOR_PUBL_FR', title: 'Forêts publiques & domaniales' },
		])
		expect(result.outputFormats).toEqual(['GML2', 'SHAPE', 'MIDMIF', 'KML'])
		// The parameters of the address are kept in the capabilities request.
		expect(hits.at(-1)).toContain('map=%2Fx.map')
	})

	it('knows a .geojson or an ArcGIS address without asking the server', async () => {
		hits.length = 0
		expect((await inspectAddress(fetcher, `${base}/a/points.geojson`)).format).toBe('geojson')
		expect((await inspectAddress(fetcher, `${base}/rest/S/FeatureServer/0`)).format).toBe('arcgis')
		expect(hits).toEqual([])
	})

	it('finds nothing in an address that is not a WFS, and nothing when the server fails', async () => {
		expect(await inspectAddress(fetcher, `${base}/plain`)).toEqual({
			format: null,
			layers: [],
			outputFormats: [],
		})
		expect(await inspectAddress(fetcher, `${base}/broken`)).toEqual({
			format: null,
			layers: [],
			outputFormats: [],
		})
	})

	it('does not send a request to an address the guard refuses', async () => {
		hits.length = 0
		await expect(inspectAddress(createSafeFetcher(), `${base}/wfs1`)).rejects.toMatchObject({
			code: 'address-refused',
		})
		await expect(inspectAddress(fetcher, 'http://169.254.169.254/wfs')).rejects.toMatchObject({
			code: 'address-refused',
		})
		expect(hits).toEqual([])
	})

	it('fills in version, output format and projection of a WFS source', async () => {
		const resolved = await resolveWfsSource(fetcher, {
			url: `${base}/wfs1`,
			format: 'wfs',
			typeName: 'PRS_FR',
		})
		// EPSG:2154 only: WGS84 is not asked for, GDAL reprojects.
		expect(resolved).toMatchObject({ version: '1.0.0', outputFormat: 'GML2' })
		expect(resolved.srsName).toBeUndefined()

		const v2 = await resolveWfsSource(fetcher, {
			url: `${base}/wfs2`,
			format: 'wfs',
			typeName: 'ns:points',
		})
		expect(v2).toMatchObject({
			version: '2.0.0',
			outputFormat: 'application/json',
			srsName: 'EPSG:4326',
		})
	})

	it('keeps a source as it came when the capabilities cannot be read', async () => {
		const source = { url: `${base}/broken`, format: 'wfs' as const, typeName: 'x' }
		expect(await resolveWfsSource(fetcher, source)).toBe(source)
	})
})
