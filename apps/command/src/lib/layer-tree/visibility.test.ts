import { describe, expect, it } from 'vitest'

import { sampleTree } from './fixtures'

import {
	cleanLayerVisibilityOverrides,
	isShownHere,
	isShownOnMap,
	layerCheckState,
	loadLayerVisibilityOverrides,
	persistLayerVisibilityOverrides,
	toggleLocalVisibility,
} from './visibility'

function memoryStorage() {
	const store = new Map<string, string>()
	return {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => void store.set(key, value),
	}
}

describe('layer visibility overrides', () => {
	it('falls back to the shared default when there is no local choice', () => {
		expect(isShownHere({}, 'a', true)).toBe(true)
		expect(isShownHere({}, 'a', false)).toBe(false)
	})

	it('a local choice wins over the default', () => {
		const overrides = toggleLocalVisibility({}, 'a', true)
		expect(overrides).toEqual({ a: false })
		expect(isShownHere(overrides, 'a', true)).toBe(false)
	})

	it('toggling back to the default forgets the local choice', () => {
		const once = toggleLocalVisibility({}, 'a', true)
		expect(toggleLocalVisibility(once, 'a', true)).toEqual({})
	})

	it('persists per user and Operation, and ignores corrupted data', () => {
		const storage = memoryStorage()
		persistLayerVisibilityOverrides(storage, 'u1', 'op', { a: false })
		expect(loadLayerVisibilityOverrides(storage, 'u1', 'op')).toEqual({ a: false })
		expect(loadLayerVisibilityOverrides(storage, 'u2', 'op')).toEqual({})
		storage.setItem('faufil-layer-visibility-u3-op', '{oops')
		expect(loadLayerVisibilityOverrides(storage, 'u3', 'op')).toEqual({})
	})

	it('drops entries for rows that no longer exist', () => {
		const overrides = { a: false, gone: true }
		expect(cleanLayerVisibilityOverrides(overrides, new Set(['a']))).toEqual({ a: false })
		expect(cleanLayerVisibilityOverrides(overrides, new Set(['a', 'gone']))).toBe(overrides)
	})

	it('a row shows on the map only when it and every ancestor are checked', () => {
		const tree = sampleTree()
		expect(isShownOnMap(tree, {}, 'f1')).toBe(true)
		expect(isShownOnMap(tree, { A: false }, 'f1')).toBe(false)
		expect(isShownOnMap(tree, { A: false }, 's1')).toBe(true)
		expect(isShownOnMap(tree, { B: false }, 's1')).toBe(false)
		// Unchecking a Calque keeps the children's own boxes: checking it back restores them.
		expect(isShownOnMap(tree, { A: false, f1: false }, 'f2')).toBe(false)
		expect(isShownOnMap(tree, { f1: false }, 'f2')).toBe(true)
		expect(isShownOnMap(tree, { f1: false }, 'f1')).toBe(false)
	})

	it('a Calque is indeterminate when part of its content is unchecked', () => {
		const tree = sampleTree()
		expect(layerCheckState(tree, {}, 'A')).toBe('checked')
		expect(layerCheckState(tree, { f1: false }, 'A')).toBe('indeterminate')
		expect(layerCheckState(tree, { f1: false }, 'A1')).toBe('indeterminate')
		expect(layerCheckState(tree, { f1: false }, 'A2')).toBe('checked')
		expect(layerCheckState(tree, { A: false }, 'A')).toBe('unchecked')
		expect(layerCheckState(tree, { s1: false }, 'B')).toBe('indeterminate')
	})
})
