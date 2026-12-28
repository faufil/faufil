import { haversineDistanceMeters } from './geo'
import { projectPositionOntoRoute } from './route-progress'
import type { RouteGeometry } from './routing'

// How far an Asset may stray from its route's geometry before the
// server recomputes the route. Beyond it the position is « hors du tracé »: the share of
// the old line left ahead means nothing, so the figures left keep the server's until the
// new route arrives.
export const ROUTE_DEVIATION_METERS = 75

type LonLat = [number, number]

export function routeLengthMeters(coordinates: readonly LonLat[]): number {
	let total = 0
	for (let i = 0; i < coordinates.length - 1; i++) {
		const [aLon, aLat] = coordinates[i] as LonLat
		const [bLon, bLat] = coordinates[i + 1] as LonLat
		total += haversineDistanceMeters({ lat: aLat, lon: aLon }, { lat: bLat, lon: bLon })
	}
	return total
}

// Share of the route still ahead of `position`, between 0 and 1, or null when it
// cannot be measured (degenerate line, or `position` off the route).
export function remainingRouteShare(
	geometry: RouteGeometry,
	position: { lat: number; lon: number },
): number | null {
	const coordinates = geometry.coordinates as LonLat[]
	if (coordinates.length < 2) return null
	const total = routeLengthMeters(coordinates)
	if (total === 0) return null
	const { segmentIndex, point, distanceToRouteMeters } = projectPositionOntoRoute(
		geometry,
		position,
	)
	if (distanceToRouteMeters > ROUTE_DEVIATION_METERS) return null
	return Math.min(1, routeLengthMeters([point, ...coordinates.slice(segmentIndex + 1)]) / total)
}
