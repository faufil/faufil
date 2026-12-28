import { describe, expect, it } from 'vitest'

import { drawDestinationLayerId, layerPathLabel } from './draw-destination'
import { sampleTree } from './fixtures'

const tree = sampleTree()
const layer = tree.layers.find((l) => l.parentLayerId !== null) ?? tree.layers[0]
const rootLayer = tree.layers.find((l) => l.parentLayerId === null)
const feature = tree.features[0]
const none = new Set<string>()

describe('drawDestinationLayerId', () => {
	it('prefers the Calque picked with « Changer »', () => {
		expect(drawDestinationLayerId(tree, layer?.id ?? null, feature?.id ?? null, none)).toBe(
			layer?.id,
		)
	})

	it('falls back to the selected Calque, or the one holding the selected Objet', () => {
		expect(drawDestinationLayerId(tree, null, rootLayer?.id ?? null, none)).toBe(rootLayer?.id)
		expect(drawDestinationLayerId(tree, null, feature?.id ?? null, none)).toBe(feature?.layerId)
	})

	it('is null with nothing selected, and ignores a Calque that no longer exists', () => {
		expect(drawDestinationLayerId(tree, null, null, none)).toBeNull()
		expect(drawDestinationLayerId(tree, 'gone', null, none)).toBeNull()
	})
})

describe('drawDestinationLayerId with a Calque lié', () => {
	it('never draws into it, whether picked, selected or holding the selection', () => {
		if (!rootLayer || !feature) throw new Error('fixture is incomplete')
		const linked = new Set([rootLayer.id, feature.layerId])
		expect(drawDestinationLayerId(tree, rootLayer.id, null, linked)).toBeNull()
		expect(drawDestinationLayerId(tree, null, rootLayer.id, linked)).toBeNull()
		expect(drawDestinationLayerId(tree, null, feature.id, linked)).toBeNull()
	})
})

describe('layerPathLabel', () => {
	it('joins the names from the root down', () => {
		if (!layer) throw new Error('fixture has no layer')
		const label = layerPathLabel(tree, layer.id, ' / ')
		expect(label.endsWith(layer.name)).toBe(true)
	})
})
