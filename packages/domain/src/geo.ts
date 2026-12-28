import type { OperationPerimeter } from './operation'
import type { RouteGeometry } from './routing'
import type { ZoneGeometry } from './zone'

export const EARTH_RADIUS_METERS = 6_371_000

// straight-line ("à vol d'oiseau") distance between two coordinates.
// Deliberately not a real route length: used for App Terrain's own proximity/arrival
// checks, as a fallback distance label, and as the reference/live
// distance behind App PC's dispatch progress bar — not a substitute for the routing
// pipeline's own route geometry/distance/duration (§5.4, packages/shared/src/routing.ts).
// Shared here (rather than duplicated a third time) now that both apps need it.
export function haversineDistanceMeters(
	from: { lat: number; lon: number },
	to: { lat: number; lon: number },
): number {
	const toRad = (deg: number) => (deg * Math.PI) / 180
	const dLat = toRad(to.lat - from.lat)
	const dLon = toRad(to.lon - from.lon)
	const a =
		Math.sin(dLat / 2) ** 2 +
		Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLon / 2) ** 2
	return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(a))
}

// Initial compass bearing (degrees, 0 = north, clockwise) from one coordinate
// to another. Used to synthesize a plausible `heading` for a moving fake Moyen and to
// steer a bounded random walk back toward its spawn. Great-circle initial bearing;
// exact enough at the few-kilometre scale a single Operation spans.
export function bearingDegrees(
	from: { lat: number; lon: number },
	to: { lat: number; lon: number },
): number {
	const toRad = (deg: number) => (deg * Math.PI) / 180
	const φ1 = toRad(from.lat)
	const φ2 = toRad(to.lat)
	const Δλ = toRad(to.lon - from.lon)
	const y = Math.sin(Δλ) * Math.cos(φ2)
	const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)
	return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

// The point reached by travelling `distanceMeters` from `from` on a compass
// `bearingDeg`. Local equirectangular step (metres → degrees, longitude scaled by
// latitude), the same flat-earth approximation the rest of this file already trades
// exactness for at Operation scale.
export function destinationPoint(
	from: { lat: number; lon: number },
	bearingDeg: number,
	distanceMeters: number,
): { lat: number; lon: number } {
	const bearing = (bearingDeg * Math.PI) / 180
	const north = distanceMeters * Math.cos(bearing)
	const east = distanceMeters * Math.sin(bearing)
	const dLat = north / 111_320
	const dLon = east / (111_320 * Math.cos((from.lat * Math.PI) / 180))
	return { lat: from.lat + dLat, lon: from.lon + dLon }
}

export interface GeoPoint {
	lat: number
	lon: number
}

// A geodesic circle around `center` as a closed GeoJSON Polygon ring (last point
// repeats the first, as `zoneGeometrySchema` and ORS's `avoid_polygons` expect). Keeps an
// itinerary out of a circle (radius set per Operation) around each `dangerous` POI, beside
// the `interdite` Zones; also the zone théorique. Same equirectangular step as the
// rest of this file, close enough for a map at the scale of an Operation.
export function circlePolygon(center: GeoPoint, radiusMeters: number, segments = 32): ZoneGeometry {
	const ring: [number, number][] = []
	for (let i = 0; i < segments; i++) {
		const { lat, lon } = destinationPoint(center, (i / segments) * 360, radiusMeters)
		ring.push([lon, lat])
	}
	ring.push(ring[0])
	return { type: 'Polygon', coordinates: [ring] }
}

// Orientation sign of the triplet (a, b, c): +1 CCW, -1 CW, 0 collinear.
// Planar (lon/lat treated as x/y), like the rest of this file's obstacle geometry —
// exact enough for a boolean crossing test at Operation scale.
function orientation(a: [number, number], b: [number, number], c: [number, number]): number {
	const v = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
	return v > 0 ? 1 : v < 0 ? -1 : 0
}

// Is point `p` on segment [a, b], given the three are already collinear?
function onSegment(a: [number, number], p: [number, number], b: [number, number]): boolean {
	return (
		Math.min(a[0], b[0]) <= p[0] &&
		p[0] <= Math.max(a[0], b[0]) &&
		Math.min(a[1], b[1]) <= p[1] &&
		p[1] <= Math.max(a[1], b[1])
	)
}

// Do segments [p1, p2] and [p3, p4] intersect (proper crossing or a collinear
// overlap/touch)? Standard orientation test.
function segmentsIntersect(
	p1: [number, number],
	p2: [number, number],
	p3: [number, number],
	p4: [number, number],
): boolean {
	const o1 = orientation(p1, p2, p3)
	const o2 = orientation(p1, p2, p4)
	const o3 = orientation(p3, p4, p1)
	const o4 = orientation(p3, p4, p2)
	if (o1 !== o2 && o3 !== o4) return true
	if (o1 === 0 && onSegment(p1, p3, p2)) return true
	if (o2 === 0 && onSegment(p1, p4, p2)) return true
	if (o3 === 0 && onSegment(p3, p1, p4)) return true
	if (o4 === 0 && onSegment(p3, p2, p4)) return true
	return false
}

// Is point `p` inside `ring` (a closed polygon ring)? Even-odd ray cast.
function pointInRing(p: [number, number], ring: [number, number][]): boolean {
	const [x, y] = p
	let inside = false
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i]
		const [xj, yj] = ring[j]
		const straddles = yi > y !== yj > y
		if (straddles && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
	}
	return inside
}

// Is `point` inside `polygon` (outer ring, minus its holes)? Planar, like above.
export function isPointInPolygon(point: GeoPoint, polygon: ZoneGeometry): boolean {
	const p: [number, number] = [point.lon, point.lat]
	const [outer, ...holes] = polygon.coordinates
	if (!outer || !pointInRing(p, outer)) return false
	return !holes.some((hole) => pointInRing(p, hole))
}

// Does a computed route's geometry (a LineString) intersect an obstacle
// polygon (a Zone's `interdite` geometry)? True when any route vertex sits inside the
// polygon's exterior ring, or any route segment crosses any ring edge — so both "the
// route ends/starts inside the Zone" and "the route passes clean through it" count.
// Feeds the automatic route recompute: an active POI-Assignment route that intersects a
// newly-active `interdite` Zone must be recomputed to route around it. Planar test in
// lon/lat, matching `distanceToRouteGeometryMeters`' own Operation-scale approximation.
export function routeIntersectsPolygon(route: RouteGeometry, polygon: ZoneGeometry): boolean {
	const ring = polygon.coordinates[0]
	if (!ring || ring.length < 4) return false
	const coords = route.coordinates as [number, number][]

	for (const vertex of coords) {
		if (pointInRing(vertex, ring)) return true
	}
	for (let i = 0; i < coords.length - 1; i++) {
		for (let j = 0; j < ring.length - 1; j++) {
			if (segmentsIntersect(coords[i], coords[i + 1], ring[j], ring[j + 1])) return true
		}
	}
	return false
}

export type MapFraming =
	| { kind: 'none' }
	| { kind: 'point'; center: GeoPoint }
	| { kind: 'bounds'; ne: GeoPoint; sw: GeoPoint }

// Margin as a fraction of each axis's own span, so a tight cluster gets
// a proportionally tight margin and a spread-out one a proportionally larger
// one, rather than a fixed pixel/degree padding that would either crowd a
// wide Operation or over-zoom-out a tight one. First-pass default, tunable
// after real-world testing, same precedent as label-declutter.ts's own
// thresholds.
const FRAMING_MARGIN_RATIO = 0.25

// Floor for the margin above, in degrees: points on the same latitude (or longitude) would
// otherwise give a zero span, a box flat on that axis. ~0.01° (about 1.1 km, less in longitude
// away from the equator) keeps a tight cluster from an absurd zoom-out.
const FRAMING_MIN_MARGIN_DEG = 0.01

// Computes how a map should initially frame a set of known points (an
// Operation's current Asset/POI positions) — replacing a fixed fallback
// center (previously Paris on App PC, an effectively unset "world" default
// on App Terrain) with one that actually shows the Operation's own data on
// first load. Three cases:
// - No points at all → 'none', caller keeps its own existing fallback (there
//   is nothing better to show).
// - Exactly one point, or several that all coincide → 'point', no bounding
//   box makes sense on a single coordinate — caller centers on it at a fixed
//   zoom, same pattern already used by every "Localiser" flow in both apps.
// - Two or more distinct points → 'bounds', a box containing every point
//   with margin on each side so none sit flush against the viewport edge.
export function computeMapFraming(points: Array<GeoPoint>): MapFraming {
	if (points.length === 0) return { kind: 'none' }

	let minLat = points[0].lat
	let maxLat = points[0].lat
	let minLon = points[0].lon
	let maxLon = points[0].lon
	for (const point of points) {
		minLat = Math.min(minLat, point.lat)
		maxLat = Math.max(maxLat, point.lat)
		minLon = Math.min(minLon, point.lon)
		maxLon = Math.max(maxLon, point.lon)
	}

	if (minLat === maxLat && minLon === maxLon) {
		return { kind: 'point', center: { lat: minLat, lon: minLon } }
	}

	const latMargin = Math.max((maxLat - minLat) * FRAMING_MARGIN_RATIO, FRAMING_MIN_MARGIN_DEG)
	const lonMargin = Math.max((maxLon - minLon) * FRAMING_MARGIN_RATIO, FRAMING_MIN_MARGIN_DEG)
	return {
		kind: 'bounds',
		sw: { lat: minLat - latMargin, lon: minLon - lonMargin },
		ne: { lat: maxLat + latMargin, lon: maxLon + lonMargin },
	}
}

// /décision 4 — a fixed box around a single point, since a
// lone point has no natural extent of its own to suggest a rectangle from
// (mirrors computeMapFraming's own 'point' case, which likewise leaves the
// zoom/box choice to the caller).
export const PERIMETER_SUGGESTION_SINGLE_POINT_MARGIN_DEG = 0.05

// Turns a computed Cadrage into a starting-point Périmètre
// suggestion, shared by the Réglages numeric fields and the map's own draw-mode
// "Utiliser la suggestion". Never applied on its own by
// either caller: a Périmètre only ever changes on an
// explicit save.
export function perimeterSuggestionFromFraming(framing: MapFraming): OperationPerimeter | null {
	if (framing.kind === 'bounds') {
		return {
			west: framing.sw.lon,
			south: framing.sw.lat,
			east: framing.ne.lon,
			north: framing.ne.lat,
		}
	}
	if (framing.kind === 'point') {
		const margin = PERIMETER_SUGGESTION_SINGLE_POINT_MARGIN_DEG
		return {
			west: framing.center.lon - margin,
			south: framing.center.lat - margin,
			east: framing.center.lon + margin,
			north: framing.center.lat + margin,
		}
	}
	return null
}

// The reverse of perimeterSuggestionFromFraming above: an already-
// declared Périmètre expressed as the same MapFraming shape computeMapFraming
// itself returns, so a caller resolving an initial camera (a declared
// Périmètre, or else the extent of known points) can treat both sources as one
// type instead of branching on two different shapes. Always 'bounds' — a
// Périmètre is a declared rectangle (west/south/east/north), never a single
// point or an empty one.
export function perimeterToMapFraming(perimeter: OperationPerimeter): MapFraming {
	return {
		kind: 'bounds',
		sw: { lat: perimeter.south, lon: perimeter.west },
		ne: { lat: perimeter.north, lon: perimeter.east },
	}
}
