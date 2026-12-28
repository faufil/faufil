import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { analyzeGeoJsonFiles, explodeGeometry, filterToPerimeter, summarize } from './analyze'

describe('explodeGeometry', () => {
	it('splits multi-part geometries and drops altitude', () => {
		expect(
			explodeGeometry({
				type: 'MultiPoint',
				coordinates: [
					[1, 2, 30],
					[3, 4],
				],
			}),
		).toEqual([
			{ type: 'Point', coordinates: [1, 2] },
			{ type: 'Point', coordinates: [3, 4] },
		])
		expect(
			explodeGeometry({
				type: 'GeometryCollection',
				geometries: [
					{ type: 'Point', coordinates: [1, 2] },
					{
						type: 'MultiLineString',
						coordinates: [
							[
								[0, 0],
								[1, 1],
							],
							[
								[2, 2],
								[3, 3],
							],
						],
					},
				],
			}),
		).toHaveLength(3)
	})

	it('flags what it cannot read as null', () => {
		expect(explodeGeometry(null)).toEqual([null])
		expect(explodeGeometry({ type: 'Point', coordinates: ['a', 'b'] })).toEqual([null])
		expect(explodeGeometry({ type: 'Circle' })).toEqual([null])
	})
})

describe('analyzeGeoJsonFiles', () => {
	let dir: string
	beforeAll(async () => {
		dir = await mkdtemp(join(tmpdir(), 'analyze-test-'))
	})
	afterAll(async () => {
		await rm(dir, { recursive: true, force: true })
	})

	it('counts valid and invalid objects, names them and keeps attributes as text', async () => {
		const file = join(dir, 'a.geojson')
		await writeFile(
			file,
			JSON.stringify({
				type: 'FeatureCollection',
				features: [
					{
						type: 'Feature',
						properties: { Nom: 'Poste', niveau: 3, vide: null, objet: { a: 1 } },
						geometry: { type: 'Point', coordinates: [2.35, 48.85] },
					},
					// A ring that is not closed, a null geometry, a latitude out of range.
					{
						type: 'Feature',
						properties: {},
						geometry: {
							type: 'Polygon',
							coordinates: [
								[
									[0, 0],
									[1, 0],
									[1, 1],
									[0, 1],
								],
							],
						},
					},
					{ type: 'Feature', properties: {}, geometry: null },
					{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [0, 95] } },
				],
			}),
		)
		const analysis = await analyzeGeoJsonFiles([file])
		expect(analysis.objects).toHaveLength(1)
		expect(analysis.invalidCount).toBe(3)
		expect(analysis.objects[0]).toMatchObject({
			name: 'Poste',
			properties: { Nom: 'Poste', niveau: '3', objet: '{"a":1}' },
		})
		expect(analysis.objects[0]?.properties).not.toHaveProperty('vide')
	})

	it('summarises the extent, the geometry counts and the Périmètre', async () => {
		const file = join(dir, 'b.geojson')
		await writeFile(
			file,
			JSON.stringify({
				type: 'FeatureCollection',
				features: [
					{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [2, 48] } },
					{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [3, 49] } },
				],
			}),
		)
		const analysis = await analyzeGeoJsonFiles([file])
		const base = {
			format: 'geojson' as const,
			crs: { name: 'WGS 84', epsg: 4326 },
			layerNames: ['b'],
		}
		const perimeter = { west: 1.5, south: 47.5, east: 2.5, north: 48.5 }
		expect(summarize(analysis, base, perimeter, 2000)).toMatchObject({
			featureCount: 2,
			byGeometry: { point: 2, line: 0, polygon: 0 },
			extent: [2, 48, 3, 49],
			inPerimeterCount: 1,
			asLinkedLayer: false,
		})
		expect(summarize(analysis, base, null, 1).asLinkedLayer).toBe(true)
		expect(filterToPerimeter(analysis.objects, perimeter)).toHaveLength(1)
	})
})
