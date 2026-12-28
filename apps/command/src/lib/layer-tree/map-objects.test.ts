import { describe, expect, it } from 'vitest'

import { feature, layer, sampleTree } from './fixtures'
import {
	featuresBounds,
	featuresUnder,
	resolveFeatureStyle,
	visibleLayerFeatures,
} from './map-objects'

describe('visibleLayerFeatures', () => {
	it('shows every object when nothing is hidden', () => {
		expect(visibleLayerFeatures(sampleTree(), {}).map((f) => f.id)).toEqual(['f1', 'f2', 'f3'])
	})

	it('hides what sits under a hidden layer, at any depth', () => {
		expect(visibleLayerFeatures(sampleTree(), { A1: false }).map((f) => f.id)).toEqual(['f3'])
		expect(visibleLayerFeatures(sampleTree(), { A: false })).toEqual([])
	})

	it('honours a layer hidden by default and a local choice that shows it', () => {
		const tree = sampleTree()
		tree.layers[1] = { ...layer('A1', 'A', 'Secteurs'), defaultVisible: false }
		expect(visibleLayerFeatures(tree, {}).map((f) => f.id)).toEqual(['f3'])
		expect(visibleLayerFeatures(tree, { A1: true }).map((f) => f.id)).toEqual(['f1', 'f2', 'f3'])
	})

	it('hides a single object by a local choice', () => {
		expect(visibleLayerFeatures(sampleTree(), { f1: false }).map((f) => f.id)).toEqual(['f2', 'f3'])
	})
})

describe('style and framing', () => {
	it('inherits the nearest layer style, an object override winning', () => {
		const tree = sampleTree()
		tree.layers[0] = { ...layer('A', null, 'Comptage'), color: '#112233', strokeWidth: 4 }
		tree.features[0] = { ...feature('f1', 'A1'), color: '#445566' }
		expect(resolveFeatureStyle(tree, tree.features[0])).toMatchObject({
			color: '#445566',
			strokeWidth: 4,
		})
		expect(resolveFeatureStyle(tree, tree.features[1])).toMatchObject({ color: '#112233' })
	})

	it('computes the bounds of a set of objects', () => {
		const tree = sampleTree()
		tree.features[0] = {
			...feature('f1', 'A1'),
			geometry: {
				type: 'LineString',
				coordinates: [
					[1, 2],
					[5, -3],
				],
			},
		}
		expect(featuresBounds(tree.features)).toEqual([1, -3, 5, 2])
		expect(featuresBounds([])).toBeNull()
	})

	it('frames a layer with everything under it', () => {
		expect(featuresUnder(sampleTree(), { kind: 'layer', id: 'A' }).map((f) => f.id)).toEqual([
			'f1',
			'f2',
			'f3',
		])
		expect(featuresUnder(sampleTree(), { kind: 'layer', id: 'A2' })).toEqual([])
		expect(featuresUnder(sampleTree(), { kind: 'feature', id: 'f2' }).map((f) => f.id)).toEqual([
			'f2',
		])
	})
})
