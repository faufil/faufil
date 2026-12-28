import { describe, expect, it, vi } from 'vitest'

import { rowMoves } from './phone-settings-row'

// The buttons that stand in for dragging a Type: the whole new order.
describe('rowMoves', () => {
	const ids = ['a', 'b', 'c']

	it('moves a row up or down by one, sending the whole list', () => {
		const reorder = vi.fn()
		const moves = rowMoves(ids, 'b', reorder)
		moves.up?.()
		expect(reorder).toHaveBeenLastCalledWith(['b', 'a', 'c'])
		moves.down?.()
		expect(reorder).toHaveBeenLastCalledWith(['a', 'c', 'b'])
	})

	it('has no « Monter » on the first row and no « Descendre » on the last', () => {
		expect(rowMoves(ids, 'a', vi.fn()).up).toBeUndefined()
		expect(rowMoves(ids, 'c', vi.fn()).down).toBeUndefined()
	})

	it('has nothing for a row not in the list', () => {
		expect(rowMoves(ids, 'z', vi.fn())).toEqual({})
	})
})
