import { describe, expect, it } from 'vitest'

import {
	collectLayerSubtreeIds,
	countLayerSubtree,
	describeConvertedFeature,
	layerFeatureGeometrySchema,
	resolveLayerStyle,
	wouldCreateLayerCycle,
} from './layer'

const none = { color: null, strokeWidth: null, fillOpacity: null }

describe('layerFeatureGeometrySchema', () => {
	it('accepts a point, a line and a closed polygon', () => {
		expect(
			layerFeatureGeometrySchema.safeParse({ type: 'Point', coordinates: [2.3, 48.8] }).success,
		).toBe(true)
		expect(
			layerFeatureGeometrySchema.safeParse({
				type: 'LineString',
				coordinates: [
					[2, 48],
					[3, 49],
				],
			}).success,
		).toBe(true)
		expect(
			layerFeatureGeometrySchema.safeParse({
				type: 'Polygon',
				coordinates: [
					[
						[0, 0],
						[1, 0],
						[1, 1],
						[0, 0],
					],
				],
			}).success,
		).toBe(true)
	})

	it('rejects an open ring, a one-vertex line and out-of-range WGS84', () => {
		expect(
			layerFeatureGeometrySchema.safeParse({
				type: 'Polygon',
				coordinates: [
					[
						[0, 0],
						[1, 0],
						[1, 1],
						[0, 1],
					],
				],
			}).success,
		).toBe(false)
		expect(
			layerFeatureGeometrySchema.safeParse({ type: 'LineString', coordinates: [[2, 48]] }).success,
		).toBe(false)
		expect(
			layerFeatureGeometrySchema.safeParse({ type: 'Point', coordinates: [200, 10] }).success,
		).toBe(false)
		expect(
			layerFeatureGeometrySchema.safeParse({ type: 'Point', coordinates: [10, 95] }).success,
		).toBe(false)
		expect(
			layerFeatureGeometrySchema.safeParse({ type: 'Point', coordinates: [Number.NaN, 10] })
				.success,
		).toBe(false)
	})
})

describe('layer tree rules', () => {
	// a > b > c, and d beside a
	const layers = [
		{ id: 'a', parentLayerId: null },
		{ id: 'b', parentLayerId: 'a' },
		{ id: 'c', parentLayerId: 'b' },
		{ id: 'd', parentLayerId: null },
	]

	it('detects a move into itself or a descendant, not into a sibling branch or the root', () => {
		expect(wouldCreateLayerCycle(layers, 'a', 'a')).toBe(true)
		expect(wouldCreateLayerCycle(layers, 'a', 'c')).toBe(true)
		expect(wouldCreateLayerCycle(layers, 'b', 'c')).toBe(true)
		expect(wouldCreateLayerCycle(layers, 'a', 'd')).toBe(false)
		expect(wouldCreateLayerCycle(layers, 'c', 'a')).toBe(false)
		expect(wouldCreateLayerCycle(layers, 'c', null)).toBe(false)
	})

	it('collects a subtree and counts what a deletion takes', () => {
		expect([...collectLayerSubtreeIds(layers, 'a')].sort()).toEqual(['a', 'b', 'c'])
		const features = [{ layerId: 'a' }, { layerId: 'c' }, { layerId: 'c' }, { layerId: 'd' }]
		const sources = [{ layerId: 'b' }, { layerId: 'd' }, { layerId: null }]
		expect(countLayerSubtree(layers, features, sources, 'a')).toEqual({
			layers: 2,
			features: 3,
			sources: 1,
		})
	})
})

describe('resolveLayerStyle', () => {
	it('takes the nearest ancestor value per field, then the feature override', () => {
		const layers = [
			{ id: 'a', parentLayerId: null, color: '#ff0000', strokeWidth: 5, fillOpacity: null },
			{ id: 'b', parentLayerId: 'a', ...none, strokeWidth: 3 },
		]
		expect(resolveLayerStyle(layers, 'b')).toEqual({
			color: '#ff0000',
			strokeWidth: 3,
			fillOpacity: 20,
		})
		expect(resolveLayerStyle(layers, 'b', { ...none, color: '#00ff00' }).color).toBe('#00ff00')
	})
})

describe('describeConvertedFeature', () => {
	it('appends attributes as « clé : valeur » lines after the description', () => {
		expect(describeConvertedFeature('Point d’eau', { debit: '40 m3/h', etat: 'ok' })).toBe(
			'Point d’eau\ndebit : 40 m3/h\netat : ok',
		)
		expect(describeConvertedFeature('', { a: 'b' })).toBe('a : b')
		expect(describeConvertedFeature('seul', {})).toBe('seul')
	})
})
