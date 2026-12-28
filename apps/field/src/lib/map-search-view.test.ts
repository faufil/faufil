import { MAP_EDGE_PX } from './map-chrome-layout'
import {
	type SearchEntity,
	type SearchPlace,
	type SearchViewInput,
	resolveSearchView,
	searchResultsMaxHeight,
} from './map-search-view'

const here = { lat: 45.75, lon: 4.85 }

function entity(id: string, name: string, lat: number, kind: SearchEntity['kind'] = 'poi') {
	return { kind, id, name, lat, lon: 4.85, icon: 'Flag', color: '#3b82f6' } satisfies SearchEntity
}

const secours = entity('secours', 'Poste de secours', 45.758)
const equipe = entity('equipe', 'Équipe Rhône', 45.753, 'moyen')
const colis = entity('colis', 'Colis 1', 45.761)
const pont: SearchPlace = { name: 'Pont Lafayette', context: 'Lyon', lat: 45.76, lon: 4.85 }

function input(overrides: Partial<SearchViewInput> = {}): SearchViewInput {
	return {
		query: '',
		entities: [secours, equipe, colis],
		from: here,
		locale: 'fr',
		placesUnavailable: false,
		placesAnswer: null,
		...overrides,
	}
}

describe('resolveSearchView', () => {
	it('before typing, lists the nearest Moyens and POI with their distance', () => {
		const view = resolveSearchView(input())

		expect(view.entitiesTitle).toBe('nearest')
		expect(view.entities.map((r) => r.item.id)).toEqual(['equipe', 'secours', 'colis'])
		expect(view.entities[0].distanceMeters).toBeGreaterThan(0)
		expect(view.places).toEqual({ state: 'hidden' })
		expect(view.noResults).toBe(false)
	})

	it('without a position, sorts by name with no distance and no error', () => {
		const view = resolveSearchView(input({ from: null }))

		expect(view.entities.map((r) => r.item.name)).toEqual([
			'Colis 1',
			'Équipe Rhône',
			'Poste de secours',
		])
		expect(view.entities.every((r) => r.distanceMeters === null)).toBe(true)
	})

	it('while typing, shows the matching Moyens and POI at once, places still on the way', () => {
		const view = resolveSearchView(input({ query: 'po' }))

		expect(view.entitiesTitle).toBe('entities')
		expect(view.entities.map((r) => r.item.id)).toEqual(['secours'])
		expect(view.places).toEqual({ state: 'pending' })
		expect(view.noResults).toBe(false)
	})

	it('shows the places once the geocoder has answered this very text', () => {
		const view = resolveSearchView(
			input({ query: 'pont', placesAnswer: { query: 'pont', places: [pont] } }),
		)

		expect(view.places.state).toBe('ready')
		if (view.places.state !== 'ready') return
		expect(view.places.rows[0].item.name).toBe('Pont Lafayette')
		expect(view.places.rows[0].distanceMeters).toBeGreaterThan(1000)
	})

	it('never shows an answer to an older text', () => {
		const view = resolveSearchView(
			input({ query: 'pont l', placesAnswer: { query: 'pont', places: [pont] } }),
		)

		expect(view.places).toEqual({ state: 'pending' })
	})

	it('offline, Moyens and POI stay searchable and the places say why they are empty', () => {
		const view = resolveSearchView(input({ query: 'po', placesUnavailable: true }))

		expect(view.entities.map((r) => r.item.id)).toEqual(['secours'])
		expect(view.places).toEqual({ state: 'offline' })
		expect(view.noResults).toBe(false)
	})

	it('says « Aucun résultat » only once the places have answered empty too', () => {
		expect(resolveSearchView(input({ query: 'zz' })).noResults).toBe(false)
		const view = resolveSearchView(
			input({ query: 'zz', placesAnswer: { query: 'zz', places: [] } }),
		)

		expect(view.entities).toEqual([])
		expect(view.places).toEqual({ state: 'hidden' })
		expect(view.noResults).toBe(true)
	})

	it('does not ask the geocoder for a single character', () => {
		const view = resolveSearchView(input({ query: 'c' }))

		expect(view.entities.map((r) => r.item.id)).toEqual(['secours', 'colis'])
		expect(view.places).toEqual({ state: 'hidden' })
	})
})

describe('searchResultsMaxHeight', () => {
	it('stops above the keyboard, so the last result stays reachable', () => {
		const max = searchResultsMaxHeight({
			top: 106,
			overlayHeight: 760,
			windowHeight: 844,
			keyboardHeight: 300,
		})

		expect(max).toBe(844 - 300 - 106 - MAP_EDGE_PX)
	})

	it('keyboard closed, stops at the bottom of the map', () => {
		const max = searchResultsMaxHeight({
			top: 106,
			overlayHeight: 760,
			windowHeight: 844,
			keyboardHeight: 0,
		})

		expect(max).toBe(760 - 106 - MAP_EDGE_PX)
	})
})
