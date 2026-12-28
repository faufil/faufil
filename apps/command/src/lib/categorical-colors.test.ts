import { describe, expect, it } from 'vitest'

import { assignCategoricalColors } from './categorical-colors'

describe('assignCategoricalColors', () => {
	it('assigns a distinct color to each id', () => {
		const colors = assignCategoricalColors(['user-a', 'user-b', 'user-c'])

		expect(colors.size).toBe(3)
		const values = [...colors.values()]
		expect(new Set(values).size).toBe(3)
	})

	it('assigns colors deterministically, independent of input order', () => {
		const forward = assignCategoricalColors(['user-a', 'user-b'])
		const reversed = assignCategoricalColors(['user-b', 'user-a'])

		expect(forward.get('user-a')).toBe(reversed.get('user-a'))
		expect(forward.get('user-b')).toBe(reversed.get('user-b'))
	})

	it('dedupes repeated ids', () => {
		const colors = assignCategoricalColors(['user-a', 'user-a', 'user-b'])

		expect(colors.size).toBe(2)
	})

	it('is stable across repeated calls with the exact same id set', () => {
		const first = assignCategoricalColors(['user-a', 'user-b'])
		const second = assignCategoricalColors(['user-a', 'user-b'])

		expect(second.get('user-a')).toBe(first.get('user-a'))
		expect(second.get('user-b')).toBe(first.get('user-b'))
	})

	it('returns an empty map for no ids', () => {
		expect(assignCategoricalColors([]).size).toBe(0)
	})

	it('cycles the palette gracefully past 8 distinct ids instead of throwing', () => {
		const ids = Array.from({ length: 10 }, (_, i) => `user-${i}`)
		const colors = assignCategoricalColors(ids)

		expect(colors.size).toBe(10)
		for (const id of ids) {
			expect(colors.get(id)).toMatch(/^#[0-9a-f]{6}$/)
		}
	})
})
