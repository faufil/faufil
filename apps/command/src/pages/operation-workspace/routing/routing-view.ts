// What the Routage tab shows, derived from `tour.list`, the active
// Dépêches' routes and the Operation's POI. Pure, shared by the panel and the map layer.
import type { RouteGeometry } from '@faufil/domain'

import { type TourCardContext, buildTourCard } from './routing-tour-card'

export interface RoutingTour {
	assetId: string
	head: { id: string; poiId: string | null; targetAssetId: string | null } | null
	stops: { id: string; poiId: string; pinned: boolean }[]
	legs: { poiId: string; geometry: RouteGeometry | null; durationSeconds: number | null }[] | null
}

export interface HeadRoute {
	poiAssignmentId: string
	status: string
	geometry: RouteGeometry | null
	durationSeconds: number | null
	computedAt: Date | string
}

export interface RoutingPoint {
	key: string
	rank: number
	name: string
	poiId: string | null
	// Set on planned POI only: the head is not a stop.
	stopId: string | null
	pinned: boolean
	enRoute: boolean
	eta: number | null
	position: { lat: number; lon: number } | null
}

export interface RoutingCard {
	assetId: string
	assetName: string
	points: RoutingPoint[]
	// The head is reached (or cancelled) and a planned POI waits.
	canAdvance: boolean
	// A Moyen in Pause keeps its Tournée, nothing starts.
	paused: boolean
	currentLine: RouteGeometry | null
	plannedLines: RouteGeometry[]
}

interface Input {
	tours: RoutingTour[]
	assets: { id: string; name: string; paused?: boolean }[]
	pois: { id: string; name: string; lat: number | null; lon: number | null }[]
	headRoutes: HeadRoute[]
	now: number
}

export function buildRoutingView({ tours, assets, pois, headRoutes, now }: Input) {
	const assetNames = new Map(assets.map((asset) => [asset.id, asset.name]))
	const poiById = new Map(pois.map((poi) => [poi.id, poi]))
	const positionOf = (poiId: string | null) => {
		const poi = poiId ? poiById.get(poiId) : undefined
		return poi && poi.lat !== null && poi.lon !== null ? { lat: poi.lat, lon: poi.lon } : null
	}

	const context: TourCardContext = {
		assets,
		assetNames,
		poiNameOf: (poiId) => (poiId ? poiById.get(poiId)?.name : undefined),
		positionOf,
		headRoutes,
		now,
	}
	const cards: RoutingCard[] = tours.map((tour) => buildTourCard(tour, context))
	cards.sort((a, b) => a.assetName.localeCompare(b.assetName, 'fr'))

	const taken = new Set(
		tours.flatMap((tour) => [tour.head?.poiId, ...tour.stops.map((stop) => stop.poiId)]),
	)
	// One unknown leg and the end of the whole Operation is unknown.
	const etas = cards.flatMap((card) => card.points.map((point) => point.eta))
	const known = etas.filter((eta) => eta !== null)
	return {
		cards,
		pointCount: cards.reduce((total, card) => total + card.points.length, 0),
		estimatedEnd: known.length > 0 && known.length === etas.length ? Math.max(...known) : null,
		freePoiCount: pois.filter((poi) => !taken.has(poi.id)).length,
	}
}

export function tourGeoJSON(cards: RoutingCard[], colors: Map<string, string>) {
	const feature = (card: RoutingCard, geometry: RouteGeometry, planned: boolean) => ({
		type: 'Feature' as const,
		geometry,
		properties: { color: colors.get(card.assetId) ?? '', planned },
	})
	return {
		type: 'FeatureCollection' as const,
		features: cards.flatMap((card) => [
			...(card.currentLine ? [feature(card, card.currentLine, false)] : []),
			...card.plannedLines.map((geometry) => feature(card, geometry, true)),
		]),
	}
}
