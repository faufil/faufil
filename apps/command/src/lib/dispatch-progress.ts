import { haversineDistanceMeters } from '@faufil/domain'

// What the Moyen card's second line says about a destination: the
// name, and how far it still is. The straight-line progress bar and its icon are gone:
// the distance is read as a number now, with the route's own ETA when there is a route.
// Each field is independently optional (same "don't gate the whole line on one missing
// field" precedent as the MissionBanner ETA).
export interface DispatchProgress {
	// Kept under the name `poiName` (not a generic `destinationName`) to limit the diff:
	// it holds either the POI's name or, for a target-Asset dispatch, the target's own.
	poiName: string
	kind: 'poi' | 'asset'
	// The route's distance when there is one, otherwise the straight line (`approximate`).
	distanceMeters: number | null
	// Only ever set with a route: a straight line carries no ETA.
	durationSeconds: number | null
	// True when the distance is « à vol d'oiseau » (no ORS, nautical/aerial profile,
	// failed computation): shown with a « ~ », without an ETA.
	approximate: boolean
	// When the Dépêche was acknowledged as arrived (« sur place depuis »).
	arrivedAt: Date | null
}

interface LatLon {
	lat: number
	lon: number
}

export interface DispatchProgressAssignment {
	id: string
	poiId: string | null
	targetAssetId: string | null
	arrivedAt?: Date | string | null
}

export interface DispatchProgressRoute {
	status: string
	distanceMeters: number | null
	durationSeconds: number | null
}

// The polymorphic destination a dispatch is headed to — a fixed
// POI or another Asset in motion — already resolved by the caller (see
// use-dispatch-progress.ts) into the one shape this function needs, indifferent to
// which branch produced it.
export interface DispatchProgressDestination {
	name: string
	kind: 'poi' | 'asset'
	position: LatLon | undefined
}

// Pure — no store/query access, everything arrives already resolved — so it's testable
// with plain literals instead of a mounted panel. Null only when the destination itself
// cannot be resolved (a deleted POI or Moyen): a missing route no longer hides the line.
export function computeDispatchProgress(params: {
	assignment: DispatchProgressAssignment
	route: DispatchProgressRoute | undefined
	position: LatLon | undefined
	destination: DispatchProgressDestination | undefined
}): DispatchProgress | null {
	const { assignment, route, position, destination } = params
	if (!destination) return null

	const routeOk = route?.status === 'ok'
	const routeDistance = routeOk && route.distanceMeters != null ? route.distanceMeters : null
	const straightLine =
		routeDistance == null && position && destination.position
			? haversineDistanceMeters(position, destination.position)
			: null

	return {
		poiName: destination.name,
		kind: destination.kind,
		distanceMeters: routeDistance ?? straightLine,
		durationSeconds: routeDistance != null && route ? route.durationSeconds : null,
		approximate: routeDistance == null && straightLine != null,
		arrivedAt: assignment.arrivedAt ? new Date(assignment.arrivedAt) : null,
	}
}
