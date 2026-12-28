import { type RouteGeometry, computeRouteProgress } from '@faufil/domain'

// Masks the portion of a dispatch route already travelled by the
// dispatched Asset, same client-side projection App Terrain already applies
// (@faufil/domain's computeRouteProgress, moved there for exactly this reuse).
// Falls back to the full, untruncated geometry when the Asset's live position
// isn't known yet (e.g. before its first GPS fix lands) rather than hiding the
// line entirely — same precedent as App Terrain's buildRouteTraceGeoJSON.
export function maskTravelledPortion(
	geometry: RouteGeometry,
	position: { lat: number; lon: number } | undefined,
): RouteGeometry {
	if (!position) return geometry
	return computeRouteProgress(geometry, position).remainingGeometry
}

// A dashed MapLibre line layer crashes (`Cannot read properties of null (reading
// 'y')`, in its `setConstantDashPositions` dash builder) when handed a degenerate
// LineString: fewer than two vertices, or a vertex that isn't a finite [lon, lat]
// pair. Route geometries can degenerate two ways — a routing engine returning a 0/1
// point route (origin ≈ destination), or `maskTravelledPortion` collapsing the
// remaining portion as the Asset reaches the end. This gate keeps such a feature out
// of the source entirely so the layer never sees one.
export function hasRenderableLineGeometry(geometry: RouteGeometry): boolean {
	const coords = geometry.coordinates
	if (!Array.isArray(coords) || coords.length < 2) return false
	return coords.every(
		(point) =>
			Array.isArray(point) &&
			point.length >= 2 &&
			Number.isFinite(point[0]) &&
			Number.isFinite(point[1]),
	)
}

// Both formatters moved to @faufil/domain (they were byte-identical in
// apps/field). Distance is re-exported unchanged; duration is now an escalating,
// i18n'd shape, so its callers go through @faufil/i18n's duration-label instead.
export { formatDistanceMeters } from '@faufil/domain'

/**
 * Computes the geographic midpoint along a polyline geometry (LineString coordinates).
 * Accumulates Euclidean distance between adjacent vertices and interpolates the position at half the total length.
 */
export function computeRouteMidpoint(
	coordinates: Array<[number, number]>,
): [number, number] | null {
	if (!coordinates || coordinates.length === 0) return null
	if (coordinates.length === 1) return coordinates[0]

	let totalLength = 0
	const segmentLengths: Array<number> = []

	for (let i = 0; i < coordinates.length - 1; i++) {
		const [lon1, lat1] = coordinates[i]
		const [lon2, lat2] = coordinates[i + 1]
		const dx = lon2 - lon1
		const dy = lat2 - lat1
		const dist = Math.sqrt(dx * dx + dy * dy)
		segmentLengths.push(dist)
		totalLength += dist
	}

	if (totalLength === 0) return coordinates[Math.floor(coordinates.length / 2)]

	const halfLength = totalLength / 2
	let accumulated = 0

	for (let i = 0; i < segmentLengths.length; i++) {
		const segLen = segmentLengths[i]
		if (accumulated + segLen >= halfLength) {
			const remaining = halfLength - accumulated
			const t = segLen > 0 ? remaining / segLen : 0
			const [lon1, lat1] = coordinates[i]
			const [lon2, lat2] = coordinates[i + 1]
			return [lon1 + t * (lon2 - lon1), lat1 + t * (lat2 - lat1)]
		}
		accumulated += segLen
	}

	return coordinates[coordinates.length - 1]
}
