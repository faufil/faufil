import { describe, expect, it } from 'vitest'

import { EMPTY_MOYEN_FILTER, excludedMoyenIds, isMoyenFilterActive } from './moyen-filter'

const assets = [
	{ id: 'a1', name: 'Binôme A1', statusId: 's-route', teamId: 't-a' },
	{ id: 'a2', name: 'Binôme A2', statusId: 's-dispo', teamId: 't-a' },
	{ id: 'b1', name: 'Véhicule', statusId: 's-dispo', teamId: 't-b' },
	{ id: 'c1', name: 'Chargé d’études', statusId: null, teamId: null },
]
const teamNameById = new Map([
	['t-a', 'Secteur Équipe Alpha'],
	['t-b', 'Secteur B'],
])
const crewNamesByAsset = new Map([['a1', ['Claire Étienne', 'Malik']]])

function run(statusIds: string[], query: string) {
	return excludedMoyenIds({
		assets,
		teamNameById,
		crewNamesByAsset,
		filter: { statusIds: new Set(statusIds), query },
	})
}

describe('excludedMoyenIds', () => {
	it('excludes nobody without a filter', () => {
		expect(isMoyenFilterActive(EMPTY_MOYEN_FILTER)).toBe(false)
		expect(run([], '   ').size).toBe(0)
	})

	it('keeps Moyens having any of the active statuses', () => {
		expect([...run(['s-route'], '')].sort()).toEqual(['a2', 'b1', 'c1'])
		expect([...run(['s-route', 's-dispo'], '')]).toEqual(['c1'])
	})

	it('finds a Moyen by a crew member name, without accents or case', () => {
		expect([...run([], 'etienne')].sort()).toEqual(['a2', 'b1', 'c1'])
	})

	it('finds Moyens by their Team name', () => {
		expect([...run([], 'equipe alpha')].sort()).toEqual(['b1', 'c1'])
	})

	it('finds a Moyen by its own name with an accent in the query', () => {
		expect([...run([], 'Véhicule')].sort()).toEqual(['a1', 'a2', 'c1'])
	})

	it('combines chips and text with AND', () => {
		expect([...run(['s-dispo'], 'alpha')].sort()).toEqual(['a1', 'b1', 'c1'])
	})
})
