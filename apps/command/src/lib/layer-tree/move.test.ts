import { describe, expect, it } from 'vitest'

import { sampleTree } from './fixtures'
import { moveTargets, placementFromRatio, planKeyboardMove, planMove } from './move'

describe('placementFromRatio', () => {
	it('splits a layer row into before / into / after', () => {
		expect(placementFromRatio(0.1, true, false)).toBe('before')
		expect(placementFromRatio(0.5, true, false)).toBe('into')
		expect(placementFromRatio(0.9, true, false)).toBe('after')
		expect(placementFromRatio(0.9, true, true)).toBe('into')
	})

	it('splits any other row in two halves', () => {
		expect(placementFromRatio(0.4, false, false)).toBe('before')
		expect(placementFromRatio(0.6, false, false)).toBe('after')
	})
})

describe('planMove', () => {
	const tree = sampleTree()

	it('drops into a layer as its last child', () => {
		expect(planMove(tree, { kind: 'feature', id: 'f3' }, { type: 'into', layerId: 'A2' })).toEqual({
			kind: 'feature',
			id: 'f3',
			parentLayerId: 'A2',
		})
	})

	it('drops between two siblings with the rank among the same kind', () => {
		expect(
			planMove(
				tree,
				{ kind: 'layer', id: 'B' },
				{ type: 'before', siblingKind: 'layer', siblingId: 'A' },
			),
		).toEqual({ kind: 'layer', id: 'B', parentLayerId: null, index: 0 })
		expect(
			planMove(
				tree,
				{ kind: 'layer', id: 'A2' },
				{ type: 'before', siblingKind: 'layer', siblingId: 'A1' },
			),
		).toEqual({ kind: 'layer', id: 'A2', parentLayerId: 'A', index: 0 })
	})

	it('refuses a layer into itself or one of its descendants', () => {
		expect(planMove(tree, { kind: 'layer', id: 'A' }, { type: 'into', layerId: 'A1' })).toBeNull()
		expect(planMove(tree, { kind: 'layer', id: 'A' }, { type: 'into', layerId: 'A' })).toBeNull()
	})

	it('refuses an object at the root', () => {
		expect(
			planMove(tree, { kind: 'feature', id: 'f1' }, { type: 'into', layerId: null }),
		).toBeNull()
	})

	it('moves a source to the root', () => {
		expect(planMove(tree, { kind: 'source', id: 's1' }, { type: 'into', layerId: null })).toEqual({
			kind: 'source',
			id: 's1',
			parentLayerId: null,
		})
	})
})

describe('keyboard move and menu targets', () => {
	const tree = sampleTree()

	it('Maj + arrow asks for the same move a drop would', () => {
		expect(planKeyboardMove(tree, { kind: 'layer', id: 'A2' }, 'up')).toEqual(
			planMove(
				tree,
				{ kind: 'layer', id: 'A2' },
				{ type: 'before', siblingKind: 'layer', siblingId: 'A1' },
			),
		)
		expect(planKeyboardMove(tree, { kind: 'layer', id: 'A1' }, 'up')).toBeNull()
		expect(planKeyboardMove(tree, { kind: 'layer', id: 'B' }, 'down')).toBeNull()
	})

	it('« Déplacer vers… » never offers a layer itself or its descendants', () => {
		expect(moveTargets(tree, { kind: 'layer', id: 'A' })).toEqual(['B'])
		expect(moveTargets(tree, { kind: 'feature', id: 'f1' })).toEqual(['A', 'A1', 'A2', 'B'])
	})
})
