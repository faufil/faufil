import { describe, expect, it } from 'vitest'

import { excludedMoyenIds } from './moyen-filter'

// Paramètres › Moyens et équipes searches the Type too, and folds accents.
const assets = [
	{ id: 'a1', name: 'Patrouille 1', statusId: null, teamId: 't-nord', assetTypeId: 'ty-foot' },
	{ id: 'a2', name: 'Zodiac', statusId: null, teamId: null, assetTypeId: 'ty-boat' },
]
const teamNameById = new Map([['t-nord', 'Nord']])
const crewNamesByAsset = new Map([['a1', ['Gaël Morvan']]])
const typeNameById = new Map([
	['ty-foot', 'À pied'],
	['ty-boat', 'Bateau'],
])

function run(query: string, types?: ReadonlyMap<string, string>) {
	const filter = { statusIds: new Set<string>(), query }
	const excluded = excludedMoyenIds({
		assets,
		teamNameById,
		crewNamesByAsset,
		typeNameById: types,
		filter,
	})
	return assets.filter((asset) => !excluded.has(asset.id)).map((asset) => asset.id)
}

describe('excludedMoyenIds with Types', () => {
	it('finds « gael » in a crew of Gaël', () => {
		expect(run('gael')).toEqual(['a1'])
	})

	it('finds a Moyen by its Type, accents aside', () => {
		expect(run('a pied', typeNameById)).toEqual(['a1'])
		expect(run('bateau', typeNameById)).toEqual(['a2'])
	})

	it('leaves the Type out when the Types are not given', () => {
		expect(run('bateau')).toEqual([])
	})
})
