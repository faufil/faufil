import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

import { attributesFromTilestats } from '@faufil/domain'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { convertToPmtiles } from './gdal'

const hasGdal = spawnSync('ogr2ogr', ['--version'], { encoding: 'utf8' }).status === 0
if (!hasGdal && process.env.CI) throw new Error('GDAL (ogr2ogr) is required for these tests')

// The JSON metadata of a PMTiles v3 archive: offset and length are little-endian
// uint64 at bytes 24 and 32 of the header, compressed as byte 97 says (2 = gzip).
function pmtilesMetadata(archive: Buffer): unknown {
	const offset = Number(archive.readBigUInt64LE(24))
	const length = Number(archive.readBigUInt64LE(32))
	const raw = archive.subarray(offset, offset + length)
	const compression = archive.readUInt8(97)
	return JSON.parse((compression === 2 ? gunzipSync(raw) : raw).toString('utf8'))
}

// A Calque lié is styled from what GDAL already writes in
// the PMTiles metadata: attribute types, values, minimum and maximum.
describe.skipIf(!hasGdal)('attributes of a PMTiles produced by GDAL', () => {
	let dir = ''
	beforeAll(async () => {
		dir = await mkdtemp(join(tmpdir(), 'navis-tilestats-'))
	})
	afterAll(async () => {
		await rm(dir, { recursive: true, force: true })
	})

	it('lists text and number attributes with their values and range', async () => {
		const source = join(dir, 'points.geojson')
		await writeFile(
			source,
			JSON.stringify({
				type: 'FeatureCollection',
				features: Array.from({ length: 30 }, (_, i) => ({
					type: 'Feature',
					properties: { nom: `Bassin ${i}`, type: i % 2 ? 'Citerne' : 'Poteau', capacite: 10 + i },
					geometry: { type: 'Point', coordinates: [4.9 + i / 1000, 45.8] },
				})),
			}),
		)
		const destination = join(dir, 'points.pmtiles')
		await convertToPmtiles('geojson', source, ['points'], destination)

		const attributes = attributesFromTilestats(pmtilesMetadata(await readFile(destination)))
		const byKey = new Map(attributes.map((attribute) => [attribute.key, attribute]))
		expect(byKey.get('nom')).toMatchObject({ kind: 'text' })
		expect(byKey.get('type')?.values.sort()).toEqual(['Citerne', 'Poteau'])
		expect(byKey.get('capacite')).toMatchObject({ kind: 'number', min: 10, max: 39 })
	})
})
