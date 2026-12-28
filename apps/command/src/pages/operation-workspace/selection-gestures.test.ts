import { describe, expect, it } from 'vitest'

import {
	displayedAssetOrder,
	idsInScreenBox,
	isSelectAllShortcut,
	rangeSelection,
	screenBox,
} from './selection-gestures'

describe('rangeSelection', () => {
	const order = ['a1', 'a2', 'b1', 'b2', 'c1']

	it('returns every Moyen between the anchor and the target, in display order', () => {
		expect(rangeSelection(order, 'a2', 'b2')).toEqual(['a2', 'b1', 'b2'])
	})

	it('works upwards too', () => {
		expect(rangeSelection(order, 'c1', 'b1')).toEqual(['b1', 'b2', 'c1'])
	})

	it('crosses two Équipes', () => {
		const shown = displayedAssetOrder(
			[{ id: 'A' }, { id: 'B' }],
			new Map([
				['A', [{ id: 'a1' }, { id: 'a2' }]],
				['B', [{ id: 'b1' }, { id: 'b2' }]],
			]),
			[{ id: 'none1' }],
		)
		expect(rangeSelection(shown, 'a2', 'b1')).toEqual(['a2', 'b1'])
		expect(rangeSelection(shown, 'a1', 'none1')).toEqual(['a1', 'a2', 'b1', 'b2', 'none1'])
	})

	it('skips the Moyens a filter hides (they are not in the displayed order)', () => {
		const shown = ['a1', 'b1', 'c1'] // a2 and b2 filtered out
		expect(rangeSelection(shown, 'a1', 'c1')).toEqual(['a1', 'b1', 'c1'])
	})

	it('has no range without an anchor, or when the anchor is no longer shown', () => {
		expect(rangeSelection(order, null, 'b1')).toBeNull()
		expect(rangeSelection(['a1', 'b1'], 'a2', 'b1')).toBeNull()
	})
})

describe('displayedAssetOrder', () => {
	it('lists the shown Équipes in order, then the Moyens without one', () => {
		expect(
			displayedAssetOrder(
				[{ id: 'B' }, { id: 'A' }, { id: 'empty' }],
				new Map([
					['A', [{ id: 'a1' }]],
					['B', [{ id: 'b1' }, { id: 'b2' }]],
				]),
				[{ id: 'x' }],
			),
		).toEqual(['b1', 'b2', 'a1', 'x'])
	})
})

describe('idsInScreenBox', () => {
	const points = [
		{ assetId: 'in', x: 50, y: 50 },
		{ assetId: 'edge', x: 100, y: 10 },
		{ assetId: 'out', x: 150, y: 50 },
	]

	it('keeps the points inside the box, edges included', () => {
		expect(idsInScreenBox(points, screenBox({ x: 10, y: 10 }, { x: 100, y: 100 }))).toEqual([
			'in',
			'edge',
		])
	})

	it('accepts a box drawn in any direction', () => {
		expect(idsInScreenBox(points, screenBox({ x: 160, y: 0 }, { x: 120, y: 80 }))).toEqual(['out'])
	})
})

describe('isSelectAllShortcut', () => {
	const div = document.createElement('div')

	it('is Ctrl + A or Cmd + A outside a text field', () => {
		expect(isSelectAllShortcut({ key: 'a', ctrlKey: true, metaKey: false, target: div })).toBe(true)
		expect(isSelectAllShortcut({ key: 'A', ctrlKey: false, metaKey: true, target: div })).toBe(true)
		expect(isSelectAllShortcut({ key: 'a', ctrlKey: false, metaKey: false, target: div })).toBe(
			false,
		)
		expect(isSelectAllShortcut({ key: 'b', ctrlKey: true, metaKey: false, target: div })).toBe(
			false,
		)
	})

	it('leaves a text field its own select-all', () => {
		const input = document.createElement('input')
		const textarea = document.createElement('textarea')
		const editable = document.createElement('div')
		editable.setAttribute('contenteditable', 'true')
		for (const target of [input, textarea, editable]) {
			expect(isSelectAllShortcut({ key: 'a', ctrlKey: true, metaKey: false, target })).toBe(false)
		}
	})

	it('still applies on the pastille checkbox', () => {
		const checkbox = document.createElement('input')
		checkbox.type = 'checkbox'
		expect(isSelectAllShortcut({ key: 'a', ctrlKey: true, metaKey: false, target: checkbox })).toBe(
			true,
		)
	})
})
