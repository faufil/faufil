import { spawnSync } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { inspectSource } from './gdal'

// GDAL downloads the schema a GML names in `xsi:schemaLocation` when the address
// looks like a WFS DescribeFeatureType, by itself and outside the guarded fetcher.
const hasGdal = spawnSync('ogrinfo', ['--version'], { encoding: 'utf8' }).status === 0
if (!hasGdal && process.env.CI) throw new Error('GDAL (ogrinfo) is required for these tests')

describe.skipIf(!hasGdal)('GML read by GDAL', () => {
	let work = ''
	let server: http.Server
	let base = ''
	const hits: string[] = []

	beforeAll(async () => {
		work = await mkdtemp(join(tmpdir(), 'navis-gml-'))
		server = http.createServer((req, res) => {
			hits.push(req.url ?? '')
			res.writeHead(200, { 'content-type': 'text/xml' })
			res.end('<?xml version="1.0"?><xsd:schema xmlns:xsd="http://www.w3.org/2001/XMLSchema"/>')
		})
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
		base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
	})

	afterAll(async () => {
		await new Promise((resolve) => server.close(resolve))
		await rm(work, { recursive: true, force: true })
	})

	it('reads a GML without calling the schema address it names', async () => {
		// A WFS 1.1 answer: GDAL 3.13 fetches this schema, not a WFS 2.0 one.
		const schema = `${base}/wfs?service=WFS&amp;version=1.1.0&amp;request=DescribeFeatureType&amp;typeName=ns:pts`
		const path = join(work, 'source.gml')
		await writeFile(
			path,
			`<?xml version="1.0" encoding="UTF-8"?>
<wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs" xmlns:gml="http://www.opengis.net/gml" xmlns:ns="http://example.test/ns" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://example.test/ns ${schema}">
  <gml:featureMember><ns:pts gml:id="p.1"><ns:name>A</ns:name><ns:geom><gml:Point srsName="EPSG:4326"><gml:pos>48.85 2.35</gml:pos></gml:Point></ns:geom></ns:pts></gml:featureMember>
</wfs:FeatureCollection>
`,
		)
		const [layer] = await inspectSource('gml', path)
		expect(layer).toMatchObject({ name: 'pts', featureCount: 1 })
		expect(hits).toEqual([])
	})
})
