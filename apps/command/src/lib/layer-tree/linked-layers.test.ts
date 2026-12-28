import { describe, expect, it } from 'vitest'

import { sampleTree } from './fixtures'
import { popupAttributes, visibleLinkedLayerIds } from './linked-layers'

describe('visibleLinkedLayerIds', () => {
	const tree = sampleTree()
	const root = tree.layers.find((layer) => layer.parentLayerId === null)
	const child = tree.layers.find((layer) => layer.parentLayerId !== null)

	it('keeps a linked layer whose chain is shown', () => {
		if (!root) throw new Error('fixture has no root layer')
		expect(visibleLinkedLayerIds(tree, {}, [root.id])).toEqual(root.defaultVisible ? [root.id] : [])
	})

	it('drops a layer hidden on this workstation', () => {
		if (!root) throw new Error('fixture has no root layer')
		expect(visibleLinkedLayerIds(tree, { [root.id]: false }, [root.id])).toEqual([])
	})

	it('drops a layer under a hidden parent, and an unknown id', () => {
		if (!child?.parentLayerId) throw new Error('fixture has no nested layer')
		expect(visibleLinkedLayerIds(tree, { [child.parentLayerId]: false }, [child.id])).toEqual([])
		expect(visibleLinkedLayerIds(tree, {}, ['00000000-0000-4000-8000-000000000000'])).toEqual([])
	})
})

describe('popupAttributes', () => {
	it('takes the name from a name-like attribute and lists the rest', () => {
		expect(
			popupAttributes({
				code_insee: '01275',
				nom: 'Neyron',
				population: 2712,
				empty: '',
				nothing: null,
			}),
		).toEqual({
			name: 'Neyron',
			lines: [
				['code_insee', '01275'],
				['population', '2712'],
			],
		})
	})

	it('copes with no properties', () => {
		expect(popupAttributes(undefined)).toEqual({ name: '', lines: [] })
	})
})
