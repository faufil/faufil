import { describe, expect, it } from 'vitest'

import { type MoyenSearchItem, matchOperationEntities } from './map-search-filter'

function moyen(id: string, name: string): MoyenSearchItem {
	return { id, name, lat: 48.85, lon: 2.35 }
}

// A minimal stand-in for `PoiRow` (only the fields the matcher reads) — this file
// doesn't need the real tRPC-derived type, and `matchOperationEntities` is generic
// over it precisely so this test (and the real caller) can supply their own shape.
interface TestPoi {
	id: string
	name: string
	lat: number | null
	lon: number | null
}

function poi(id: string, name: string, lat: number | null, lon: number | null): TestPoi {
	return { id, name, lat, lon }
}

describe('matchOperationEntities', () => {
	const moyens = [moyen('a', 'Ambulance 1'), moyen('b', 'VSAV 2'), moyen('c', 'Chef de groupe')]
	const pois = [
		poi('p1', 'PC Sécurité', 48.86, 2.34),
		poi('p2', 'Point de rassemblement', 48.87, 2.33),
		poi('p3', 'Sans position', null, null),
	]

	it('matches Moyens by case-insensitive substring', () => {
		const result = matchOperationEntities('ambul', moyens, pois, 8)
		expect(result.moyens.map((m) => m.id)).toEqual(['a'])
	})

	it('matches on any part of the name, case-insensitively', () => {
		expect(matchOperationEntities('GROUPE', moyens, pois, 8).moyens.map((m) => m.id)).toEqual(['c'])
	})

	it('matches located POIs and excludes any without coordinates', () => {
		const result = matchOperationEntities('s', moyens, pois, 8)
		// "PC Sécurité" and "Point de rassemblement" both contain "s"; "Sans position"
		// also matches by name but has null lat/lon → dropped (nothing to fly to).
		expect(result.pois.map((p) => p.id).sort()).toEqual(['p1', 'p2'])
		expect(result.pois.every((p) => p.lat !== null && p.lon !== null)).toBe(true)
	})

	it('caps each list at max', () => {
		const many = Array.from({ length: 20 }, (_, i) => moyen(`m${i}`, `Moyen ${i}`))
		expect(matchOperationEntities('moyen', many, pois, 8).moyens).toHaveLength(8)
	})

	it('returns nothing for a blank query', () => {
		const result = matchOperationEntities('   ', moyens, pois, 8)
		expect(result.moyens).toEqual([])
		expect(result.pois).toEqual([])
	})

	it('returns nothing when nothing matches', () => {
		expect(matchOperationEntities('zzz', moyens, pois, 8)).toEqual({ moyens: [], pois: [] })
	})
})
