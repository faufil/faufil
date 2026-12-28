import { describe, expect, it } from 'vitest'

import { isNameTaken } from './type-names'

const rows = [
	{ id: 'a', name: 'Interdite' },
	{ id: 'b', name: 'Secteur' },
]

describe('isNameTaken', () => {
	it('flags a name another Type already carries, ignoring case and surrounding spaces', () => {
		expect(isNameTaken('  interdite ', rows)).toBe(true)
	})

	it('does not flag the Type being renamed against its own name', () => {
		expect(isNameTaken('Interdite', rows, 'a')).toBe(false)
	})

	it('does not flag a new name, an empty one, or while the list is loading', () => {
		expect(isNameTaken('Sans réseau', rows)).toBe(false)
		expect(isNameTaken('   ', rows)).toBe(false)
		expect(isNameTaken('Interdite', undefined)).toBe(false)
	})
})
