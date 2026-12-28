import { describe, expect, it } from 'vitest'

import {
	countAttributeValues,
	listCandidateAttributeKeys,
	resolveFeatureName,
	splitFeaturesByGeometry,
} from './import-file-parsing'
import type { GeoJsonFeatureCollection } from './import-file-parsing'

describe('resolveFeatureName', () => {
	it('prefers properties.name', () => {
		expect(resolveFeatureName({ name: 'Poteau incendie' }, 0, 'Point')).toBe('Poteau incendie')
	})
	it('falls back to properties.Name, then title', () => {
		expect(resolveFeatureName({ Name: 'PEI 12' }, 0, 'Point')).toBe('PEI 12')
		expect(resolveFeatureName({ title: 'Secteur nord' }, 0, 'Secteur')).toBe('Secteur nord')
	})
	it('falls back to a numbered placeholder when nothing matches', () => {
		expect(resolveFeatureName({ foo: 'bar' }, 2, 'Point')).toBe('Point 3')
		expect(resolveFeatureName(null, 0, 'Point')).toBe('Point 1')
	})
})

describe('splitFeaturesByGeometry', () => {
	it('splits Point features from Polygon features', () => {
		const fc: GeoJsonFeatureCollection = {
			type: 'FeatureCollection',
			features: [
				{
					type: 'Feature',
					properties: { name: 'PEI 1' },
					geometry: { type: 'Point', coordinates: [2.35, 48.85] },
				},
				{
					type: 'Feature',
					properties: { name: 'Secteur 1' },
					geometry: {
						type: 'Polygon',
						coordinates: [
							[
								[2.35, 48.85],
								[2.36, 48.85],
								[2.36, 48.86],
								[2.35, 48.86],
								[2.35, 48.85],
							],
						],
					},
				},
			],
		}
		const result = splitFeaturesByGeometry(fc)
		expect(result.points).toHaveLength(1)
		expect(result.points[0]).toMatchObject({ name: 'PEI 1', lat: 48.85, lon: 2.35 })
		expect(result.polygons).toHaveLength(1)
		expect(result.polygons[0]?.name).toBe('Secteur 1')
		expect(result.unsupportedCount).toBe(0)
	})

	it('counts, never drops, an unsupported geometry (design 3c)', () => {
		const fc: GeoJsonFeatureCollection = {
			type: 'FeatureCollection',
			features: [
				{
					type: 'Feature',
					properties: {},
					geometry: {
						type: 'LineString',
						coordinates: [
							[2.35, 48.85],
							[2.36, 48.86],
						],
					},
				},
				{ type: 'Feature', properties: null, geometry: null },
			],
		}
		const result = splitFeaturesByGeometry(fc)
		expect(result.points).toHaveLength(0)
		expect(result.polygons).toHaveLength(0)
		expect(result.unsupportedCount).toBe(2)
	})

	it('numbers fallback names independently per geometry kind', () => {
		const fc: GeoJsonFeatureCollection = {
			type: 'FeatureCollection',
			features: [
				{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [0, 0] } },
				{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [1, 1] } },
			],
		}
		const result = splitFeaturesByGeometry(fc)
		expect(result.points.map((p) => p.name)).toEqual(['Point 1', 'Point 2'])
	})
})

describe('listCandidateAttributeKeys / countAttributeValues', () => {
	const points = [
		{ name: 'a', lat: 0, lon: 0, properties: { type_pei: 'PI', other: 'x' } },
		{ name: 'b', lat: 0, lon: 0, properties: { type_pei: 'PI', other: 'y' } },
		{ name: 'c', lat: 0, lon: 0, properties: { type_pei: 'BI', other: 'z' } },
	]

	it('lists every attribute key present on at least one point', () => {
		expect(listCandidateAttributeKeys(points)).toEqual(
			expect.arrayContaining(['type_pei', 'other']),
		)
	})

	it('counts each distinct value of a chosen attribute, most frequent first', () => {
		expect(countAttributeValues(points, 'type_pei')).toEqual([
			{ value: 'PI', count: 2 },
			{ value: 'BI', count: 1 },
		])
	})
})
