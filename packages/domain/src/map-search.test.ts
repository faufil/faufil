import { describe, expect, it } from 'vitest'

import { type NamedMapEntity, matchByName } from './map-search'

function entity(id: string, name: string): NamedMapEntity {
	return { id, name, lat: 48.85, lon: 2.35 }
}

describe('matchByName', () => {
	const items = [
		entity('a', 'Ambulance 1'),
		entity('b', 'VSAV 2'),
		entity('c', 'Chef de groupe'),
		entity('d', 'PC Sécurité'),
	]

	it('matches by case-insensitive substring', () => {
		expect(matchByName('ambul', items, 8).map((i) => i.id)).toEqual(['a'])
		expect(matchByName('GROUPE', items, 8).map((i) => i.id)).toEqual(['c'])
	})

	it('matches a substring in the middle of the name, not just a prefix', () => {
		// "VSAV" contains "sav" — a prefix-only match would miss it.
		expect(matchByName('sav', items, 8).map((i) => i.id)).toEqual(['b'])
	})

	it('caps the result at max', () => {
		const many = Array.from({ length: 20 }, (_, i) => entity(`m${i}`, `Moyen ${i}`))
		expect(matchByName('moyen', many, 8)).toHaveLength(8)
	})

	it('returns nothing for a blank query', () => {
		expect(matchByName('   ', items, 8)).toEqual([])
	})

	it('returns nothing when nothing matches', () => {
		expect(matchByName('zzz', items, 8)).toEqual([])
	})
})
