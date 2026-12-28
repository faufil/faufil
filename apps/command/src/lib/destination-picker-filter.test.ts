import { describe, expect, it } from 'vitest'

import { filterPickerDestinations } from './destination-picker-filter'

const POIS = [
	{ id: 'poi-1', name: 'Poste de Secours' },
	{ id: 'poi-2', name: 'Café du Port' },
]
const ASSETS = [
	{ id: 'asset-1', name: 'VSAV 1' },
	{ id: 'asset-2', name: 'Équipe Chute' },
	{ id: 'asset-3', name: 'Binôme Nord' },
]

function pick(search: string) {
	const result = filterPickerDestinations({
		pois: POIS,
		assets: ASSETS,
		sentAssetIds: ['asset-1'],
		search,
	})
	return {
		pois: result.pois.map((poi) => poi.name),
		assets: result.assets.map((asset) => asset.name),
		searching: result.searching,
		noMatch: result.noMatch,
	}
}

describe('filterPickerDestinations', () => {
	it('filters the POIs without regard to case or accents, leaving no Moyen', () => {
		expect(pick('CAFE')).toEqual({
			pois: ['Café du Port'],
			assets: [],
			searching: true,
			noMatch: false,
		})
	})

	it('filters the Moyens by name, so a typed Moyen name leaves only that Moyen', () => {
		expect(pick('chute')).toEqual({
			pois: [],
			assets: ['Équipe Chute'],
			searching: true,
			noMatch: false,
		})
	})

	it('reports no match only when both lists are empty', () => {
		expect(pick('zzz')).toEqual({ pois: [], assets: [], searching: true, noMatch: true })
	})

	it('shows every POI and every other Moyen when the search is empty or blank', () => {
		const all = {
			pois: ['Poste de Secours', 'Café du Port'],
			assets: ['Équipe Chute', 'Binôme Nord'],
			searching: false,
			noMatch: false,
		}
		expect(pick('')).toEqual(all)
		expect(pick('   ')).toEqual(all)
	})

	it('never offers a Moyen being sent as its own destination, even when searched', () => {
		expect(pick('vsav').assets).toEqual([])
	})

	it('treats missing lists as empty', () => {
		expect(
			filterPickerDestinations({
				pois: undefined,
				assets: undefined,
				sentAssetIds: [],
				search: 'x',
			}),
		).toEqual({ pois: [], assets: [], searching: true, noMatch: true })
	})
})
