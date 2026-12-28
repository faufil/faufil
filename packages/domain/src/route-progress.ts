import { haversineDistanceMeters } from './geo'
import type { RouteGeometry } from './routing'

// Cheap local (equirectangular) projection, not a true geodesic
// nearest-point calculation: a dispatch route stays within a few kilometers of a
// single Operation's area, where this approximation's error is negligible — same
// "suggestion, not guarantee" precedent already established for
// haversineDistanceMeters itself and MapScreen's own routeSuggestionNotice.
function closestPointOnSegment(
	point: { lat: number; lon: number },
	a: [number, number],
	b: [number, number],
	lonScale: number,
): [number, number] {
	const [ax, ay] = a
	const [bx, by] = b
	const abx = (bx - ax) * lonScale
	const aby = by - ay
	const apx = (point.lon - ax) * lonScale
	const apy = point.lat - ay
	const abLenSq = abx * abx + aby * aby
	const t = abLenSq === 0 ? 0 : Math.max(0, Math.min(1, (apx * abx + apy * aby) / abLenSq))
	return [ax + (bx - ax) * t, ay + (by - ay) * t]
}

export interface RouteProgress {
	// The route's own geometry, truncated to only the portion still ahead of
	// `position` — the already-travelled portion is dropped, so this collapses
	// toward a zero-length line as the Asset approaches the route's end.
	remainingGeometry: RouteGeometry
	// Straight-line distance from `position` to the nearest point on the route's
	// polyline — how far off-course the Asset currently is.
	distanceToRouteMeters: number
}

export interface RouteProjection {
	// Index of the polyline segment `position` projects onto — the position sits
	// between `coordinates[segmentIndex]` and `coordinates[segmentIndex + 1]`.
	segmentIndex: number
	// The closest point on that segment to `position`, as a [lon, lat] pair (same
	// coordinate order as the geometry itself).
	point: [number, number]
	// Straight-line distance from `position` to `point`.
	distanceToRouteMeters: number
}

// The shared projection both computeRouteProgress (masking the
// travelled portion) and computeNextManeuver (locating the upcoming turn) build on:
// find the closest point on the route's polyline to `position` by checking every
// segment (rather than the nearest vertex: a position abeam a long segment can sit far
// from either endpoint but right on the line), returning which segment it landed on
// and where. Cheap local (equirectangular) projection, same "suggestion, not
// guarantee" precedent as the rest of this file.
export function projectPositionOntoRoute(
	geometry: RouteGeometry,
	position: { lat: number; lon: number },
): RouteProjection {
	const coords = geometry.coordinates
	const lonScale = Math.cos((position.lat * Math.PI) / 180)

	let bestIndex = 0
	let bestPoint: [number, number] = coords[0] as [number, number]
	let bestDistSq = Number.POSITIVE_INFINITY

	for (let i = 0; i < coords.length - 1; i++) {
		const a = coords[i] as [number, number]
		const b = coords[i + 1] as [number, number]
		const point = closestPointOnSegment(position, a, b, lonScale)
		const dLon = (point[0] - position.lon) * lonScale
		const dLat = point[1] - position.lat
		const distSq = dLon * dLon + dLat * dLat
		if (distSq < bestDistSq) {
			bestDistSq = distSq
			bestIndex = i
			bestPoint = point
		}
	}

	return {
		segmentIndex: bestIndex,
		point: bestPoint,
		distanceToRouteMeters: haversineDistanceMeters(position, {
			lat: bestPoint[1],
			lon: bestPoint[0],
		}),
	}
}

// straight-line distance from `position` to the nearest point anywhere
// on `geometry`'s polyline (checking every segment rather than the nearest vertex
// since a position abeam a long segment can sit far from either endpoint but right
// on the line). A thin wrapper over `projectPositionOntoRoute`'s own distance —
// unlike `computeRouteProgress` above, this doesn't special-case a degenerate
// (0/1-point) route by returning 0: `poi-assignment-routing.ts`'s deviation
// checks need the real distance to a single-point route too (e.g. an ORS
// response collapsed to one coordinate), not a hand-wave.
export function distanceToRouteGeometryMeters(
	geometry: RouteGeometry,
	position: { lat: number; lon: number },
): number {
	return projectPositionOntoRoute(geometry, position).distanceToRouteMeters
}

// Used by App Terrain and App PC, shared here so both apps mask the
// already-travelled portion of a dispatch route the same way (see @faufil/domain's
// haversineDistanceMeters for the precedent: shared rather than duplicated a
// second time). Client-side only, from geometry + position already in memory: no
// server call. Finds the closest point on the route's polyline to `position` by
// checking every segment (rather than the nearest vertex: a position abeam a long
// segment can sit far from either endpoint but right on the line), then keeps
// only the polyline from that point onward — the "trail behind" disappears as the
// Asset advances (masking) — and separately reports how far off that polyline
// `position` currently sits (feeds App Terrain's deviation-triggered
// auto-recalculation).
export function computeRouteProgress(
	geometry: RouteGeometry,
	position: { lat: number; lon: number },
): RouteProgress {
	// A LineString needs ≥ 2 vertices to project onto: with 0 or 1 there is no
	// segment to walk. Returning the geometry untouched (rather than projecting)
	// avoids `projectPositionOntoRoute` reading `coords[0]` when it's `undefined`
	// and emitting a coordinates array with a `null`/`undefined` hole — which then
	// crashes MapLibre's dashed-line builder downstream (`Cannot read properties of
	// null (reading 'y')`). A degenerate route is nothing to mask against anyway.
	if (geometry.coordinates.length < 2) {
		return { remainingGeometry: geometry, distanceToRouteMeters: 0 }
	}

	const { segmentIndex, point, distanceToRouteMeters } = projectPositionOntoRoute(
		geometry,
		position,
	)
	const remainingCoords: [number, number][] = [
		point,
		...geometry.coordinates.slice(segmentIndex + 1),
	]

	return {
		remainingGeometry: { type: 'LineString', coordinates: remainingCoords },
		distanceToRouteMeters,
	}
}
