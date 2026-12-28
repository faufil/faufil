import { describe, expect, it } from 'vitest'

import { defaultLayerTreeView, defaultShownLayerIds } from './layer-default-visibility'

const layer = (id: string, parentLayerId: string | null, defaultVisible = true) => ({
	id,
	parentLayerId,
	defaultVisible,
})
const source = (id: string, layerId: string | null, defaultVisible = true) => ({
	id,
	layerId,
	defaultVisible,
})

describe('defaultShownLayerIds', () => {
	it('keeps a Calque and a Source shown by default', () => {
		const shown = defaultShownLayerIds([layer('a', null)], [source('s', 'a'), source('r', null)])
		expect([...shown.layerIds]).toEqual(['a'])
		expect([...shown.sourceIds].sort()).toEqual(['r', 's'])
	})

	it('drops a Calque hidden by default with its whole subtree', () => {
		const shown = defaultShownLayerIds(
			[layer('a', null, false), layer('b', 'a'), layer('c', 'b'), layer('d', null)],
			[source('s', 'c'), source('t', 'd')],
		)
		expect([...shown.layerIds]).toEqual(['d'])
		expect([...shown.sourceIds]).toEqual(['t'])
	})

	it('drops a Source hidden by default under a shown Calque', () => {
		const shown = defaultShownLayerIds([layer('a', null)], [source('s', 'a', false)])
		expect(shown.sourceIds.size).toBe(0)
	})

	it('leaves out the Objets of a hidden Calque from the tree view', () => {
		const view = defaultLayerTreeView({
			layers: [layer('a', null, false), layer('b', null)],
			features: [
				{ id: 'f1', layerId: 'a' },
				{ id: 'f2', layerId: 'b' },
			],
			sources: [source('s', 'a'), source('t', 'b')],
		})
		expect(view.layers.map((row) => row.id)).toEqual(['b'])
		expect(view.features.map((row) => row.id)).toEqual(['f2'])
		expect(view.sources.map((row) => row.id)).toEqual(['t'])
	})

	it('drops a Calque whose parent is missing or part of a cycle', () => {
		const shown = defaultShownLayerIds(
			[layer('orphan', 'gone'), layer('x', 'y'), layer('y', 'x')],
			[source('s', 'gone')],
		)
		expect(shown.layerIds.size).toBe(0)
		expect(shown.sourceIds.size).toBe(0)
	})
})
