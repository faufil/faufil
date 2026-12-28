import { describe, expect, it } from 'vitest'

import { nextPosition, renumber, validateReorder } from './catalog-ordering'

// A reorder submits the complete ordered list for one scope, never a
// "move X to index Y". That makes the write idempotent, but it also means a stale or
// foreign list must be refused outright rather than silently dropping or inventing
// order.
describe('validateReorder', () => {
	it('accepts the scope’s own set in any order', () => {
		expect(validateReorder(['c', 'a', 'b'], ['a', 'b', 'c'])).toBeNull()
	})

	it('accepts an empty catalog', () => {
		expect(validateReorder([], [])).toBeNull()
	})

	it('rejects an id from outside the scope, naming it', () => {
		expect(validateReorder(['a', 'b', 'intruder'], ['a', 'b'])).toEqual({
			reason: 'unknown-id',
			ids: ['intruder'],
		})
	})

	// A client working from a stale list would omit whatever was added since — applying
	// it would leave those rows silently unordered.
	it('rejects a list missing part of the scope, naming what is missing', () => {
		expect(validateReorder(['a'], ['a', 'b', 'c'])).toEqual({
			reason: 'missing-id',
			ids: ['b', 'c'],
		})
	})

	it('rejects a repeated id before anything else', () => {
		expect(validateReorder(['a', 'a', 'b'], ['a', 'b'])).toEqual({
			reason: 'duplicate-id',
			ids: ['a'],
		})
	})

	// Duplicates are checked first on purpose: `['a','a']` against `['a','b']` is both
	// a repeat and a missing 'b', and "you sent 'a' twice" is the useful message.
	it('reports the duplicate rather than the resulting omission', () => {
		expect(validateReorder(['a', 'a'], ['a', 'b'])).toMatchObject({ reason: 'duplicate-id' })
	})
})

describe('renumber', () => {
	it('assigns a dense 0..n-1 in the submitted order', () => {
		expect(renumber(['c', 'a', 'b'])).toEqual([
			{ id: 'c', position: 0 },
			{ id: 'a', position: 1 },
			{ id: 'b', position: 2 },
		])
	})

	it('is a no-op shape for an empty list', () => {
		expect(renumber([])).toEqual([])
	})

	// Idempotence is the point of submitting the whole list: replaying the same order
	// must produce the same positions.
	it('is idempotent', () => {
		const once = renumber(['a', 'b', 'c'])
		expect(renumber(once.map((row) => row.id))).toEqual(once)
	})
})

describe('nextPosition', () => {
	it('starts an empty catalog at 0', () => {
		expect(nextPosition([])).toBe(0)
	})

	it('appends after the highest position, not the count', () => {
		// Gaps can exist mid-migration or after a delete; appending at `max + 1` keeps
		// the new row last either way, where `length` would collide.
		expect(nextPosition([0, 1, 2])).toBe(3)
		expect(nextPosition([0, 5, 2])).toBe(6)
		expect(nextPosition([7])).toBe(8)
	})
})
