import { advanceAlongRoute } from './fake-motion'
import { type GeoPoint, circlePolygon, destinationPoint, isPointInPolygon } from './geo'
import { MIN_ESTIMATE_SPEED_MPS, type ReachableAreaResult } from './position-estimate'
import type { RouteGeometry } from './routing'
import type { ZoneGeometry } from './zone'

// The point fantôme, one possible place of a Moyen whose position is no longer
// fresh. Display only: the caller has already checked `isPositionEstimable`.

export interface GhostInput {
	last: GeoPoint & { heading: number | null; speed: number | null; lastCapturedAt: Date }
	// The `ok` route of the Moyen's active Dépêche, if any.
	route: {
		geometry: RouteGeometry
		distanceMeters: number | null
		durationSeconds: number | null
	} | null
	// `position.listAverageSpeeds`, m/s.
	averageSpeedMps: number | null
	// `routing.reachableArea`, `null` while not loaded.
	area: ReachableAreaResult | null
	now: Date
}

export interface GhostPoint extends GeoPoint {
	// Compass heading the point travels in, for the marker's shape.
	heading: number
	onRoute: boolean
}

// Samples along the straight line, then a bisection at the first exit: enough to stay
// inside a jagged isochrone without walking every edge.
const STRAIGHT_LINE_SAMPLES = 64
const BOUNDARY_BISECTIONS = 20
const CIRCLE_SEGMENTS = 64

function plannedSpeed(route: NonNullable<GhostInput['route']>): number | null {
	const { distanceMeters, durationSeconds } = route
	if (!distanceMeters || !durationSeconds || durationSeconds <= 0) return null
	return distanceMeters / durationSeconds
}

// The farthest point along the line from `from` that is reached without leaving `polygon`.
function clipToPolygon(
	from: GeoPoint,
	heading: number,
	distance: number,
	polygon: ZoneGeometry,
): GeoPoint | null {
	if (!isPointInPolygon(from, polygon)) return null
	let inside = 0
	for (let i = 1; i <= STRAIGHT_LINE_SAMPLES; i++) {
		const step = (distance * i) / STRAIGHT_LINE_SAMPLES
		if (!isPointInPolygon(destinationPoint(from, heading, step), polygon)) {
			let outside = step
			for (let j = 0; j < BOUNDARY_BISECTIONS; j++) {
				const middle = (inside + outside) / 2
				if (isPointInPolygon(destinationPoint(from, heading, middle), polygon)) inside = middle
				else outside = middle
			}
			return destinationPoint(from, heading, inside)
		}
		inside = step
	}
	return destinationPoint(from, heading, distance)
}

function straightLineGhost(input: GhostInput, elapsedSeconds: number): GhostPoint | null {
	const { last, area } = input
	if (last.heading === null || last.speed === null || last.speed < MIN_ESTIMATE_SPEED_MPS) {
		return null
	}
	// The very polygon the map draws, so the point never sits outside the drawn zone.
	const polygon = area && reachableAreaPolygon(area, last)
	if (!polygon) return null
	const point = clipToPolygon(last, last.heading, last.speed * elapsedSeconds, polygon)
	return point && { ...point, heading: last.heading, onRoute: false }
}

export function estimateGhostPoint(input: GhostInput): GhostPoint | null {
	const elapsedSeconds = Math.max(
		0,
		(input.now.getTime() - input.last.lastCapturedAt.getTime()) / 1000,
	)
	if (!input.route) return straightLineGhost(input, elapsedSeconds)
	const speed = input.averageSpeedMps ?? plannedSpeed(input.route)
	if (speed === null) return null
	const advance = advanceAlongRoute(input.route.geometry, input.last, speed * elapsedSeconds)
	return { lat: advance.lat, lon: advance.lon, heading: advance.heading, onRoute: true }
}

// The zone théorique as a polygon, the circle drawn around the last position.
export function reachableAreaPolygon(
	area: ReachableAreaResult,
	center: GeoPoint,
): ZoneGeometry | null {
	if (area.status === 'ok') return area.polygon
	if (area.status === 'circle') return circlePolygon(center, area.radiusMeters, CIRCLE_SEGMENTS)
	return null
}
