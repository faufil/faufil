import { describe, expect, it } from 'vitest'

import { computeRouteProgress, distanceToRouteGeometryMeters } from './route-progress'

// A straight, roughly north-south route for easy reasoning: three vertices,
// two segments, ~111m apart in latitude (0.001° ≈ 111m).
const route = {
	type: 'LineString' as const,
	coordinates: [
		[4.85, 45.75],
		[4.85, 45.751],
		[4.85, 45.752],
	] as [number, number][],
}

describe('computeRouteProgress', () => {
	it('keeps the full route when position sits at its very start', () => {
		const { remainingGeometry, distanceToRouteMeters } = computeRouteProgress(route, {
			lat: 45.75,
			lon: 4.85,
		})

		expect(distanceToRouteMeters).toBeCloseTo(0, 1)
		expect(remainingGeometry.coordinates).toHaveLength(3)
		expect(remainingGeometry.coordinates[0]).toEqual([4.85, 45.75])
	})

	it('drops the already-travelled portion once position has advanced partway', () => {
		const { remainingGeometry, distanceToRouteMeters } = computeRouteProgress(route, {
			lat: 45.7505,
			lon: 4.85,
		})

		expect(distanceToRouteMeters).toBeCloseTo(0, 0)
		// Truncated to start from the current position onward, past the first vertex.
		expect(remainingGeometry.coordinates[0]).toEqual([4.85, 45.7505])
		expect(remainingGeometry.coordinates.at(-1)).toEqual([4.85, 45.752])
	})

	it('collapses toward a short remaining line once position nears the end', () => {
		const { remainingGeometry, distanceToRouteMeters } = computeRouteProgress(route, {
			lat: 45.7519,
			lon: 4.85,
		})

		expect(distanceToRouteMeters).toBeCloseTo(0, 0)
		expect(remainingGeometry.coordinates).toHaveLength(2)
		expect(remainingGeometry.coordinates.at(-1)).toEqual([4.85, 45.752])
	})

	it('projects onto a segment, not just the nearest vertex, for a position abeam the line', () => {
		// ~111m east of the midpoint between the first two vertices — well off
		// either endpoint, but close to perpendicular to the segment itself.
		const { distanceToRouteMeters } = computeRouteProgress(route, {
			lat: 45.7505,
			lon: 4.851,
		})

		// Roughly the perpendicular offset (~78m at this latitude for 0.001°
		// longitude), much less than the ~111m distance to either vertex.
		expect(distanceToRouteMeters).toBeGreaterThan(50)
		expect(distanceToRouteMeters).toBeLessThan(100)
	})

	it('reports a large distanceToRouteMeters when position has deviated far from the route', () => {
		const { distanceToRouteMeters } = computeRouteProgress(route, {
			lat: 45.76,
			lon: 4.86,
		})

		expect(distanceToRouteMeters).toBeGreaterThan(1000)
	})

	// A 0/1-point route (origin ≈ destination, or a routing engine returning a
	// degenerate geometry) must not be projected: the old code read `coords[0]`
	// and could emit a coordinates array with an `undefined` hole, which then
	// crashed MapLibre's dashed-line builder. The guard returns the geometry as-is.
	it('leaves a single-point route untouched instead of emitting a null-holed line', () => {
		const single = {
			type: 'LineString' as const,
			coordinates: [[4.85, 45.75]] as [number, number][],
		}
		const { remainingGeometry, distanceToRouteMeters } = computeRouteProgress(single, {
			lat: 45.75,
			lon: 4.85,
		})

		expect(remainingGeometry.coordinates).toEqual([[4.85, 45.75]])
		expect(remainingGeometry.coordinates.every((point) => point != null)).toBe(true)
		expect(distanceToRouteMeters).toBe(0)
	})

	it('leaves an empty route untouched rather than producing a coordinates array with a null hole', () => {
		const empty = { type: 'LineString' as const, coordinates: [] as [number, number][] }
		const { remainingGeometry } = computeRouteProgress(empty, { lat: 45.75, lon: 4.85 })

		expect(remainingGeometry.coordinates).toEqual([])
		expect(remainingGeometry.coordinates).not.toContain(undefined)
	})
})

// The three limit cases the old `packages/shared` copy of this calculation
// exercised (via `poi-assignment.ts`'s integration tests only) that this domain
// copy's own suite, above, doesn't otherwise cover: a single-point polyline, a
// position beyond the route's last extremity, and a zero-length segment.
describe('distanceToRouteGeometryMeters', () => {
	it('computes the real distance to a single-point route, unlike computeRouteProgress’s 0 shortcut', () => {
		const single = {
			type: 'LineString' as const,
			coordinates: [[4.85, 45.75]] as [number, number][],
		}
		// ~111m north of the single point (0.001° latitude ≈ 111m).
		const distance = distanceToRouteGeometryMeters(single, { lat: 45.751, lon: 4.85 })

		expect(distance).toBeGreaterThan(100)
		expect(distance).toBeLessThan(120)
	})

	it('clamps to the last vertex when position lies beyond the route’s final extremity', () => {
		// ~111m past the route's last vertex (45.752), in the same direction the
		// route was heading — not "behind" any segment, so the nearest point on the
		// polyline is the last vertex itself, clamped by projectPositionOntoRoute's
		// own t ∈ [0, 1].
		const distance = distanceToRouteGeometryMeters(route, { lat: 45.753, lon: 4.85 })

		expect(distance).toBeGreaterThan(100)
		expect(distance).toBeLessThan(120)
	})

	it('does not divide by zero on a zero-length segment (two consecutive identical vertices)', () => {
		const degenerate = {
			type: 'LineString' as const,
			coordinates: [
				[4.85, 45.75],
				[4.85, 45.75],
				[4.85, 45.751],
			] as [number, number][],
		}
		// Sits on the second (real) segment — a NaN leaking out of the zero-length
		// first segment's projection would poison the running `bestDistSq`
		// comparison and report the wrong (non-zero) nearest point instead.
		const distance = distanceToRouteGeometryMeters(degenerate, { lat: 45.7505, lon: 4.85 })

		expect(Number.isFinite(distance)).toBe(true)
		expect(distance).toBeCloseTo(0, 0)
	})
})
