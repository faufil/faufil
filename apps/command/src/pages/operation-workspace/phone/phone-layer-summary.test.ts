import { describe, expect, it } from 'vitest'

import type { WireLayerTree } from '@/lib/layer-tree/types'

import { layerSummary } from './phone-layer-summary'

type Feature = WireLayerTree['features'][number]
type Layer = WireLayerTree['layers'][number]

const layer = (id: string, parentLayerId: string | null = null) =>
	({ id, parentLayerId }) as unknown as Layer
const feature = (layerId: string, type: 'Point' | 'LineString' | 'Polygon') =>
	({ layerId, geometry: { type } }) as unknown as Feature
const tree = (layers: Layer[], features: Feature[], sources: { layerId: string | null }[] = []) =>
	({ layers, features, sources }) as unknown as WireLayerTree

describe('layerSummary', () => {
	it('counts the Objets of one geometry by their kind', () => {
		const t = tree([layer('a')], [feature('a', 'LineString'), feature('a', 'LineString')])
		expect(layerSummary(t, 'a')).toEqual({ key: 'lines', count: 2 })
	})

	it('says « éléments » when the kinds are mixed', () => {
		const t = tree([layer('a')], [feature('a', 'Point'), feature('a', 'Polygon')])
		expect(layerSummary(t, 'a')).toEqual({ key: 'items', count: 2 })
	})

	it('counts the sub-Calques and the images of a Calque without Objets', () => {
		const t = tree([layer('a'), layer('b', 'a'), layer('c', 'a')], [], [{ layerId: 'a' }])
		expect(layerSummary(t, 'a')).toEqual({ key: 'items', count: 3 })
	})

	it('says it is empty', () => {
		expect(layerSummary(tree([layer('a')], []), 'a')).toEqual({ key: 'empty', count: 0 })
	})

	it('only counts what sits directly in the Calque', () => {
		const t = tree([layer('a'), layer('b', 'a')], [feature('a', 'Point'), feature('b', 'Point')])
		expect(layerSummary(t, 'a')).toEqual({ key: 'items', count: 2 })
	})
})
