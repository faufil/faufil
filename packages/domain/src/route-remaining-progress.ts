import { type DurationDisplay, estimatedDuration } from './duration'
import { remainingRouteShare, routeLengthMeters } from './route-remaining-share'
import type { RouteGeometry } from './routing'

// Re-exported here so the package index keeps one line for both route modules.
export * from './route-progress'
export * from './route-remaining-share'

export interface RemainingRoute {
	geometry: RouteGeometry | null
	durationSeconds: number | null
	distanceMeters: number | null
}

export interface RemainingRouteProgress {
	distanceMeters: number
	duration: DurationDisplay
	durationSeconds: number // For sums, and « 1 h 39 » (`tripDuration`)
}

// The server's figures are for the whole route from where it was computed, so showing
// them as is froze « 3 min » all the way to the arrival: both are scaled by the share of the
// route still ahead. Without a position, a geometry, or off the route, the server's figures
// stand. The distance and the time come from the same route and the same share: a
// straight-line distance next to a route time read « 630 m · 46 min ». The server's distance,
// or the line's own length when it gave none. Null without a route duration (a route that is
// not `ok` has none) or a distance: the caller shows the straight line alone, without a time.
export function remainingRouteProgress(
	route: RemainingRoute | undefined,
	position: { lat: number; lon: number } | null,
): RemainingRouteProgress | null {
	if (route?.durationSeconds == null) return null
	const share = (position && route.geometry && remainingRouteShare(route.geometry, position)) ?? 1
	const fullDistance =
		route.distanceMeters ??
		(route.geometry ? routeLengthMeters(route.geometry.coordinates as [number, number][]) : null)
	if (fullDistance === null) return null
	return {
		distanceMeters: Math.round(fullDistance * share),
		duration: estimatedDuration(route.durationSeconds * share),
		durationSeconds: Math.round(route.durationSeconds * share),
	}
}
