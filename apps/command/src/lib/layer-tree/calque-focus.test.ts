import { describe, expect, it } from 'vitest'

import {
	type CalqueFocusState,
	applyStylePreview,
	calqueFocusLayerIds,
	splitByFocus,
} from './calque-focus'
import { feature, layer } from './fixtures'
import type { WireLayerTree } from './types'

const tree: WireLayerTree = {
	layers: [layer('a', null), layer('a1', 'a'), layer('a1x', 'a1'), layer('b', null)],
	features: [feature('fa', 'a'), feature('fb', 'b')],
	sources: [],
}
const none = new Set<string>()

function state(partial: Partial<CalqueFocusState>): CalqueFocusState {
	return {
		stylePreview: null,
		drawing: false,
		drawLayerId: null,
		selectedId: null,
		editingShapeId: null,
		...partial,
	}
}

const preview = { id: 'a1', color: '#16a34a', strokeWidth: 6, fillOpacity: 50, styleRules: null }

describe('applyStylePreview', () => {
	it('gives the previewed Calque the style being typed, and leaves the others alone', () => {
		const previewed = applyStylePreview(tree, preview)
		expect(previewed.layers.find((l) => l.id === 'a1')).toMatchObject({
			color: '#16a34a',
			strokeWidth: 6,
			fillOpacity: 50,
			name: 'a1',
		})
		expect(previewed.layers.find((l) => l.id === 'a')).toBe(tree.layers[0])
	})

	it('returns the tree itself without a preview', () => {
		expect(applyStylePreview(tree, null)).toBe(tree)
	})
})

describe('calqueFocusLayerIds', () => {
	it('is null when nothing is being set or drawn: nothing is dimmed', () => {
		expect(calqueFocusLayerIds(tree, state({}), none)).toBeNull()
	})

	it('keeps the Calque being set and its sub-Calques crisp', () => {
		expect(calqueFocusLayerIds(tree, state({ stylePreview: preview }), none)).toEqual(
			new Set(['a1', 'a1x']),
		)
	})

	it('focuses the Calque drawn into', () => {
		expect(calqueFocusLayerIds(tree, state({ drawing: true, drawLayerId: 'b' }), none)).toEqual(
			new Set(['b']),
		)
		expect(calqueFocusLayerIds(tree, state({ drawing: true, selectedId: 'fa' }), none)).toEqual(
			new Set(['a', 'a1', 'a1x']),
		)
	})

	it('dims everything while drawing into a Calque not created yet', () => {
		expect(calqueFocusLayerIds(tree, state({ drawing: true }), none)).toEqual(new Set())
	})

	it('focuses the Calque of the Objet whose shape is being edited', () => {
		expect(calqueFocusLayerIds(tree, state({ editingShapeId: 'fb' }), none)).toEqual(new Set(['b']))
	})
})

describe('splitByFocus', () => {
	const drawn = [{ properties: { id: 'fa' } }, { properties: { id: 'fb' } }]

	it('draws every Objet under the veil when nothing is focused', () => {
		expect(splitByFocus(drawn, tree, null)).toEqual({ rest: drawn, focused: [] })
		expect(splitByFocus(drawn, tree, new Set())).toEqual({ rest: drawn, focused: [] })
	})

	it('lifts the Objets of the focused Calques above it', () => {
		expect(splitByFocus(drawn, tree, new Set(['b']))).toEqual({
			rest: [drawn[0]],
			focused: [drawn[1]],
		})
	})
})
