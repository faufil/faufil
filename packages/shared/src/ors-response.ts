import { type Climb, type RouteStep, climbAlong, hasKnownElevation } from '@faufil/domain'

// Reading ORS's `/v2/directions` answer, shared by the Dépêche (`routing.ts`) and the
// Tournée (`routing-via.ts`). Nothing here throws: a malformed part is dropped.

export function parseAmount(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

// Asked with `elevation: true`, ORS adds the altitude as a third value of each
// coordinate. The geometry goes back to two dimensions (`RouteGeometry`); the altitudes are
// kept apart, null when ORS sent none or when they are all 0 (no relief loaded).
export function splitElevation(geometry: unknown): {
	geometry: unknown
	elevations: number[] | null
} {
	const coordinates = (geometry as { coordinates?: unknown } | null)?.coordinates
	if (!Array.isArray(coordinates)) return { geometry, elevations: null }
	const elevations: number[] = []
	const flat = coordinates.map((coordinate) => {
		if (!Array.isArray(coordinate) || coordinate.length !== 3) return coordinate
		if (typeof coordinate[2] === 'number') elevations.push(coordinate[2])
		return coordinate.slice(0, 2)
	})
	const known = elevations.length === coordinates.length && hasKnownElevation(elevations)
	return {
		geometry: { ...(geometry as object), coordinates: flat },
		elevations: known ? elevations : null,
	}
}

// The climb between two geometry indices, both included. Null when the relief is unknown.
export function climbBetween(elevations: number[] | null, from: number, to: number): Climb | null {
	return elevations ? climbAlong(elevations.slice(from, to + 1)) : null
}

// Narrows ORS's untyped `steps[]` to RouteStep[], dropping any entry that
// doesn't carry the fields the banner needs (a numeric maneuver `type`, a numeric
// `distance`, and a two-index `way_points`). ORS writes "-" for an unnamed road,
// normalized to null; a missing `instruction` collapses to "" (the client falls
// back to the localized maneuver `type`, not this raw text, anyway).
// `way_points` count from the start of the whole answer; `offset` brings them back
// to the start of a Tournée leg.
export function parseOrsSteps(steps: unknown, offset = 0): RouteStep[] {
	if (!Array.isArray(steps)) return []
	const parsed: RouteStep[] = []
	for (const raw of steps) {
		const step = parseStep(raw, offset)
		if (step) parsed.push(step)
	}
	return parsed
}

function parseStep(raw: unknown, offset: number): RouteStep | null {
	if (typeof raw !== 'object' || raw === null) return null
	const step = raw as {
		type?: unknown
		instruction?: unknown
		name?: unknown
		distance?: unknown
		way_points?: unknown
	}
	const { type, distance, way_points: wayPoints } = step
	if (
		typeof type !== 'number' ||
		!Number.isInteger(type) ||
		type < 0 ||
		parseAmount(distance) === null ||
		!Array.isArray(wayPoints) ||
		wayPoints.length !== 2 ||
		typeof wayPoints[0] !== 'number' ||
		typeof wayPoints[1] !== 'number' ||
		wayPoints[0] < offset
	) {
		return null
	}
	return {
		type,
		instruction: typeof step.instruction === 'string' ? step.instruction : '',
		name: typeof step.name === 'string' && step.name !== '-' ? step.name : null,
		distanceMeters: distance as number,
		wayPoints: [wayPoints[0] - offset, wayPoints[1] - offset],
	}
}
