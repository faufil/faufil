import { bearingDegrees, destinationPoint, haversineDistanceMeters } from './geo'
import { computeRouteProgress } from './route-progress'
import type { RouteGeometry } from './routing'

// The pure movement kernels behind the decoupled `fake-positions` driver.
// Kept here in @faufil/domain (which the driver is allowed to import,
// unlike server code) so the interesting logic — following a route, wandering within
// a bound — is unit-tested independently of the script's auth/tRPC plumbing.

export interface MotionState {
	lat: number
	lon: number
	// Compass heading in degrees (0 = north, clockwise) the mover is currently facing.
	heading: number
}

export interface RouteAdvance extends MotionState {
	// True once the whole remaining route is shorter than one step: the mover has
	// reached the destination and the caller should hold position (server-side
	// auto-arrival at 50 m finishes the assignment).
	arrived: boolean
}

// Advance `deltaMeters` along the still-ahead portion of `geometry` from
// `position`. Projects onto the route (`computeRouteProgress` → `remainingGeometry`,
// travelled part already trimmed), then walks vertex by vertex, accumulating segment
// lengths until the step is consumed and interpolating the final point. Heading is the
// bearing of the segment the step lands on.
export function advanceAlongRoute(
	geometry: RouteGeometry,
	position: { lat: number; lon: number },
	deltaMeters: number,
): RouteAdvance {
	const coords = computeRouteProgress(geometry, position).remainingGeometry.coordinates
	const first = coords[0]
	if (!first) return { lat: position.lat, lon: position.lon, heading: 0, arrived: true }

	let prev = { lat: first[1], lon: first[0] }
	let remaining = deltaMeters
	// Falls back to the straight-line bearing toward the route's end if every segment
	// is zero-length (a degenerate one-point remainder).
	const last = coords[coords.length - 1] as [number, number]
	let heading = bearingDegrees(prev, { lat: last[1], lon: last[0] })

	for (let i = 1; i < coords.length; i++) {
		const vertex = coords[i] as [number, number]
		const next = { lat: vertex[1], lon: vertex[0] }
		const segmentLength = haversineDistanceMeters(prev, next)
		if (segmentLength > 0) heading = bearingDegrees(prev, next)
		if (segmentLength >= remaining) {
			const point = destinationPoint(prev, heading, remaining)
			return { lat: point.lat, lon: point.lon, heading, arrived: false }
		}
		remaining -= segmentLength
		prev = next
	}
	// Consumed the entire remaining route — arrived at its end vertex.
	return { lat: prev.lat, lon: prev.lon, heading, arrived: true }
}

export interface BoundedRandomWalkParams {
	position: { lat: number; lon: number }
	heading: number
	deltaMeters: number
	spawn: { lat: number; lon: number }
	radiusMeters: number
	// Injectable for deterministic tests; defaults to Math.random.
	random?: () => number
	// Max heading change per tick (degrees). A gentle default so the path looks like
	// wandering, not teleporting.
	turnJitterDeg?: number
}

// A bounded wander for a fake Moyen with no assigned route: keep a persistent
// heading with a small random turn each tick and step `deltaMeters`, but never stray
// past `radiusMeters` of the spawn point — once outside, steer back toward spawn so the
// walk can't diverge to infinity. Deterministic under an injected `random`.
export function boundedRandomWalk(params: BoundedRandomWalkParams): MotionState {
	const random = params.random ?? Math.random
	const turnJitter = params.turnJitterDeg ?? 30
	const outsideBound = haversineDistanceMeters(params.position, params.spawn) > params.radiusMeters

	const heading = outsideBound
		? // Head back toward spawn (a little jitter so it isn't a dead-straight return).
			(bearingDegrees(params.position, params.spawn) + (random() - 0.5) * turnJitter + 360) % 360
		: (params.heading + (random() - 0.5) * 2 * turnJitter + 360) % 360

	const next = destinationPoint(params.position, heading, params.deltaMeters)
	return { lat: next.lat, lon: next.lon, heading }
}
