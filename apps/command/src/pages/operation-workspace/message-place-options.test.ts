import { describe, expect, it } from 'vitest'

import {
	type PlaceAsset,
	type PlacePoi,
	placeOptions,
	selectableOptions,
	toLocationInput,
} from './message-place-options'

const id = (n: number) => `0000000${n}-0000-4000-8000-000000000000`

const POIS: PlacePoi[] = [
	{ id: id(1), name: 'Abri de Valcroissant', icon: 'House', lat: 44.73, lon: 5.4 },
	{ id: id(2), name: 'Citerne de Laval', icon: 'Droplets', lat: 44.6824, lon: 5.4513 },
	{ id: id(3), name: 'Fumée aperçue', icon: 'Flame', lat: 44.6871, lon: 5.4602 },
	{ id: id(4), name: 'Sans coordonnées', icon: null, lat: null, lon: null },
]

const at = '2026-12-28T14:01:00.000Z'
const ASSETS: PlaceAsset[] = [
	{ id: id(5), name: 'Binôme Laval', icon: null, paused: false, position: null },
	{
		id: id(6),
		name: 'Guet Justin',
		icon: 'Binoculars',
		paused: false,
		position: { lat: 44.7, lon: 5.5, at },
	},
	{
		id: id(7),
		name: '4x4 Laval',
		icon: 'Car',
		paused: false,
		position: { lat: 44.68, lon: 5.45, at },
	},
	{
		id: id(8),
		name: 'Patrouille Romeyer',
		icon: null,
		paused: true,
		position: { lat: 44.6, lon: 5.3, at },
	},
	{ id: id(9), name: 'Drone sans position', icon: null, paused: false, position: null },
]

const ORIGIN = { assetId: id(5), point: { lat: 44.6834, lon: 5.4513 } }

function list(query: string, origin: typeof ORIGIN | null = null) {
	const options = placeOptions({ query, pois: POIS, assets: ASSETS, origin, locale: 'fr' })
	if (options.kind !== 'list') throw new Error('expected a list')
	return options
}

describe('placeOptions', () => {
	it('lists POIs then Moyens alphabetically outside a located Moyen fil', () => {
		const options = list('')
		expect(options.pois.map((o) => o.location.name)).toEqual([
			'Abri de Valcroissant',
			'Citerne de Laval',
			'Fumée aperçue',
		])
		expect(options.pois.every((o) => o.distanceMeters === null)).toBe(true)
		// Joinable first, then the greyed ones, each group by name.
		expect(options.assets.map((o) => o.location.name)).toEqual([
			'4x4 Laval',
			'Guet Justin',
			'Binôme Laval',
			'Drone sans position',
			'Patrouille Romeyer',
		])
	})

	it('sorts by distance from the fil’s Moyen, which is not offered', () => {
		const options = list('', ORIGIN)
		expect(options.pois.map((o) => o.location.name)).toEqual([
			'Citerne de Laval',
			'Fumée aperçue',
			'Abri de Valcroissant',
		])
		expect(options.pois[0]?.distanceMeters).toBeCloseTo(111, 0)
		expect(options.assets.map((o) => o.location.name)).not.toContain('Binôme Laval')
		expect(options.assets[0]?.location.name).toBe('4x4 Laval')
	})

	it('greys a Moyen in Pause or without a position, with its reason and no coordinates', () => {
		const options = list('')
		const paused = options.assets.find((o) => o.location.name === 'Patrouille Romeyer')
		const lost = options.assets.find((o) => o.location.name === 'Drone sans position')
		expect(paused).toMatchObject({ unavailable: 'paused', location: { lat: null } })
		expect(lost?.unavailable).toBe('noPosition')
		expect(selectableOptions(options).map((o) => o.location.name)).not.toContain(
			'Patrouille Romeyer',
		)
	})

	it('matches names without case or accents', () => {
		expect(list('fumee').pois.map((o) => o.location.name)).toEqual(['Fumée aperçue'])
		expect(list('LAVAL').assets.map((o) => o.location.name)).toEqual(['4x4 Laval', 'Binôme Laval'])
	})

	it('reads pasted coordinates and says in which format', () => {
		const options = placeOptions({
			query: '31T 694955 4951136',
			pois: POIS,
			assets: ASSETS,
			origin: null,
			locale: 'fr',
		})
		expect(options.kind).toBe('coordinates')
		if (options.kind !== 'coordinates') return
		expect(options.readings[0]?.format).toBe('utm')
		expect(options.readings[0]?.option.location).toMatchObject({ kind: 'point' })
		expect(options.readings[0]?.option.location.lat).toBeCloseTo(44.6871, 3)
	})

	it('finds nothing for unreadable coordinates', () => {
		const options = list('44.68 / 545')
		expect(selectableOptions(options)).toEqual([])
	})
})

describe('toLocationInput', () => {
	it('freezes a Moyen with its position time, and a point with its coordinates', () => {
		const [asset] = list('4x4').assets
		expect(asset && toLocationInput(asset.location)).toEqual({
			kind: 'asset',
			id: id(7),
			name: '4x4 Laval',
			icon: 'Car',
			lat: 44.68,
			lon: 5.45,
			positionAt: at,
		})
		const [poi] = list('citerne').pois
		expect(poi && toLocationInput(poi.location)).toMatchObject({ kind: 'poi', id: id(2) })
	})
})
