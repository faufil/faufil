import { type IconName, type RankedMapItem, matchByName, rankByDistance } from '@faufil/domain'

import { MAP_EDGE_PX } from './map-chrome-layout'

// What the map search shows (planches 16 to 19 of docs/design-refs/1648-carte-terrain).
// The geocoder is asked from two characters; the Moyens and POI filter from the first.
export const MIN_PLACE_QUERY_LENGTH = 2
const MAX_NEAREST = 5
const MAX_ENTITY_RESULTS = 8
const MAX_PLACES = 5

export interface SearchEntity {
	kind: 'moyen' | 'poi'
	id: string // the Asset id for a Moyen, the POI id for a POI
	name: string
	lat: number
	lon: number
	icon: IconName
	color: string
}

export interface SearchPlace {
	name: string
	context: string | null
	lat: number
	lon: number
}

export type PlacesSection =
	| { state: 'hidden' }
	| { state: 'pending' }
	| { state: 'offline' }
	| { state: 'ready'; rows: RankedMapItem<SearchPlace>[] }

export interface SearchView {
	// « Les plus proches » before typing, « Moyens et POI » after.
	entitiesTitle: 'nearest' | 'entities'
	entities: RankedMapItem<SearchEntity>[]
	places: PlacesSection
	noResults: boolean
}

export interface SearchViewInput {
	query: string
	entities: SearchEntity[]
	from: { lat: number; lon: number } | null | undefined
	locale: string
	ownAssetId?: string // The person's own Asset, 0 m away, not one of the nearest
	// Liaison lost, or the geocoder call itself failed.
	placesUnavailable: boolean
	// The geocoder's answer and the text it answers; an answer to an older text is never shown.
	placesAnswer: { query: string; places: SearchPlace[] } | null
}

export function resolveSearchView(input: SearchViewInput): SearchView {
	const { entities, from, locale } = input
	const query = input.query.trim()
	if (query === '') {
		const others = entities.filter(
			(entity) => !(entity.kind === 'moyen' && entity.id === input.ownAssetId),
		)
		return {
			entitiesTitle: 'nearest',
			entities: rankByDistance(others, from, MAX_NEAREST, locale),
			places: { state: 'hidden' },
			noResults: false,
		}
	}
	const matched = rankByDistance(
		matchByName(query, entities, entities.length),
		from,
		MAX_ENTITY_RESULTS,
		locale,
	)
	const places = resolvePlaces(query, input)
	return {
		entitiesTitle: 'entities',
		entities: matched,
		places,
		noResults: matched.length === 0 && places.state === 'hidden',
	}
}

function resolvePlaces(query: string, input: SearchViewInput): PlacesSection {
	if (query.length < MIN_PLACE_QUERY_LENGTH) return { state: 'hidden' }
	if (input.placesUnavailable) return { state: 'offline' }
	const answer = input.placesAnswer
	if (!answer || answer.query !== query) return { state: 'pending' }
	if (answer.places.length === 0) return { state: 'hidden' }
	return {
		state: 'ready',
		rows: rankByDistance(answer.places, input.from, MAX_PLACES, input.locale),
	}
}

// The results card's height, so its last row stays above the keyboard. `overlayHeight`
// is the map area, `windowHeight - keyboardHeight` what the keyboard leaves of the
// screen; the card starts at `top` in both (the map area starts at the screen's top).
export function searchResultsMaxHeight(input: {
	top: number
	overlayHeight: number
	windowHeight: number
	keyboardHeight: number
}): number {
	const bottom = Math.min(input.overlayHeight, input.windowHeight - input.keyboardHeight)
	return Math.max(0, bottom - input.top - MAP_EDGE_PX)
}
