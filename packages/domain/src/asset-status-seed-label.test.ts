import { describe, expect, it } from 'vitest'

import { isSeedStatusLabel } from './asset-status-seed-label'

describe('isSeedStatusLabel', () => {
	it('recognizes the French seed wording of each code', () => {
		expect(isSeedStatusLabel('available', 'Disponible')).toBe(true)
		expect(isSeedStatusLabel('out_of_service', 'Hors service')).toBe(true)
	})

	it('keeps a label the Organization renamed', () => {
		expect(isSeedStatusLabel('available', 'En rando')).toBe(false)
	})

	it('does not match the seed of another code, or a status without code', () => {
		expect(isSeedStatusLabel('active', 'Disponible')).toBe(false)
		expect(isSeedStatusLabel(null, 'Disponible')).toBe(false)
	})
})
