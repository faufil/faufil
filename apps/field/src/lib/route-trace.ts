import type { RouteGeometry } from '@faufil/domain'

import { computeRouteProgress } from './route-progress'
import type { RouterOutputs } from './trpc'

type PoiAssignmentRoute = RouterOutputs['poiAssignment']['listRoutes'][number]

export interface RouteTraceResult {
	geoJSON: GeoJSON.FeatureCollection
	// How far `position` currently sits from the drawn route's polyline;
	// `null` whenever there's no position, no matching route, or no 'ok' geometry
	// to measure a deviation against.
	distanceToRouteMeters: number | null
}

// Same filter App PC's own `routeLinesGeoJSON` applies (operation-map.tsx):
// only a `status: 'ok'` row carries a geometry worth drawing; `not_found`/`unavailable`
// rows are surfaced elsewhere (dispatch dialogs on the App PC side), never as a
// misleading line on the map. Narrowed here to the caller's own active destination —
// a field user has no reason to see anyone else's route.
export function buildRouteTraceGeoJSON(
	routes: PoiAssignmentRoute[] | undefined,
	myPoiAssignmentId: string | undefined,
	position: { lat: number; lon: number } | undefined,
): RouteTraceResult {
	const route = (routes ?? []).find((candidate) => candidate.poiAssignmentId === myPoiAssignmentId)
	if (!route || route.status !== 'ok' || route.geometry === null) {
		return { geoJSON: { type: 'FeatureCollection', features: [] }, distanceToRouteMeters: null }
	}

	// Masks the already-travelled portion: only the polyline still ahead
	// of the Asset's own live position is drawn, computed client-side from the
	// geometry already fetched (no extra server call). Falls back to the full,
	// untruncated route when position isn't known yet (e.g. before the first GPS
	// fix lands) rather than hiding the whole trace.
	let geometry: RouteGeometry = route.geometry
	let distanceToRouteMeters: number | null = null
	if (position) {
		const progress = computeRouteProgress(route.geometry, position)
		geometry = progress.remainingGeometry
		distanceToRouteMeters = progress.distanceToRouteMeters
	}

	return {
		geoJSON: {
			type: 'FeatureCollection',
			features: [
				{
					type: 'Feature',
					id: route.poiAssignmentId,
					geometry,
					properties: {},
				},
			],
		},
		distanceToRouteMeters,
	}
}
