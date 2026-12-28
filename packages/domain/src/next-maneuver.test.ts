import { describe, expect, it } from 'vitest'

import { computeNextManeuver } from './next-maneuver'
import type { RouteStep } from './routing'

// A straight, roughly north-south route: five vertices, ~111m apart in latitude
// (0.001° ≈ 111m), so distances are easy to reason about.
const route = {
	type: 'LineString' as const,
	coordinates: [
		[4.85, 45.75],
		[4.85, 45.751],
		[4.85, 45.752],
		[4.85, 45.753],
		[4.85, 45.754],
	] as [number, number][],
}

// depart at vertex 0, a right turn at vertex 2, arrive at vertex 4.
const steps: RouteStep[] = [
	{ type: 11, instruction: 'Head north', name: 'Rue A', distanceMeters: 222, wayPoints: [0, 2] },
	{
		type: 1,
		instruction: 'Turn right onto Rue B',
		name: 'Rue B',
		distanceMeters: 222,
		wayPoints: [2, 4],
	},
	{
		type: 10,
		instruction: 'Arrive at your destination',
		name: null,
		distanceMeters: 0,
		wayPoints: [4, 4],
	},
]

describe('computeNextManeuver', () => {
	it('announces the upcoming turn (not the depart the user is already past) with along-route distance', () => {
		// Halfway along the first segment (vertex 0 → 1).
		const next = computeNextManeuver(route, steps, { lat: 45.7505, lon: 4.85 })

		expect(next?.step.type).toBe(1)
		expect(next?.step.name).toBe('Rue B')
		// ~55.5m left of segment 0→1, then a full ~111m segment 1→2 to the turn.
		expect(next?.distanceMeters).toBeCloseTo(166.5, -1)
	})

	it('advances to the arrival step once the turn is behind the user', () => {
		// On the segment after the turn (vertex 2 → 3).
		const next = computeNextManeuver(route, steps, { lat: 45.7525, lon: 4.85 })

		expect(next?.step.type).toBe(10)
		// ~55.5m left of segment 2→3, then a full ~111m segment 3→4 to arrival.
		expect(next?.distanceMeters).toBeCloseTo(166.5, -1)
	})

	it('measures distance along the polyline, not straight-line, around a bend', () => {
		// An L: east for one segment, then north for one. A position at the corner
		// facing the north leg's end must count the full north leg, not the diagonal.
		const bent = {
			type: 'LineString' as const,
			coordinates: [
				[4.85, 45.75],
				[4.851, 45.75],
				[4.851, 45.751],
			] as [number, number][],
		}
		const bentSteps: RouteStep[] = [
			{ type: 11, instruction: 'Head east', name: null, distanceMeters: 78, wayPoints: [0, 1] },
			{ type: 10, instruction: 'Arrive', name: null, distanceMeters: 0, wayPoints: [2, 2] },
		]
		// Sitting at the corner (vertex 1), the arrival is one ~111m leg north.
		const next = computeNextManeuver(bent, bentSteps, { lat: 45.75, lon: 4.851 })

		expect(next?.step.type).toBe(10)
		expect(next?.distanceMeters).toBeCloseTo(111, -1)
	})

	it('returns null when the route carries no steps (nautical/aerial, or unavailable)', () => {
		expect(computeNextManeuver(route, [], { lat: 45.75, lon: 4.85 })).toBeNull()
	})

	it('returns null once no maneuver remains ahead of the position', () => {
		// Only a depart step, no turns; a position on the last segment has nothing
		// starting ahead of it.
		const departOnly: RouteStep[] = [
			{ type: 11, instruction: 'Head north', name: null, distanceMeters: 444, wayPoints: [0, 4] },
		]
		expect(computeNextManeuver(route, departOnly, { lat: 45.7535, lon: 4.85 })).toBeNull()
	})
})
