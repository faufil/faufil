import { describe, expect, it } from 'vitest'

import { advanceAlongRoute, boundedRandomWalk } from './fake-motion'
import { haversineDistanceMeters } from './geo'

// A straight, roughly north-going route: ~111m per 0.001° of latitude.
const route = {
	type: 'LineString' as const,
	coordinates: [
		[4.85, 45.75],
		[4.85, 45.751],
		[4.85, 45.752],
	] as [number, number][],
}

describe('advanceAlongRoute', () => {
	it('steps forward roughly deltaMeters along the route and faces north', () => {
		const next = advanceAlongRoute(route, { lat: 45.75, lon: 4.85 }, 55)

		expect(next.arrived).toBe(false)
		// ~55m north of the start.
		expect(haversineDistanceMeters({ lat: 45.75, lon: 4.85 }, next)).toBeCloseTo(55, -1)
		expect(next.lon).toBeCloseTo(4.85, 4)
		expect(next.lat).toBeGreaterThan(45.75)
		expect(next.heading).toBeCloseTo(0, 0) // due north
	})

	it('crosses a vertex when the step is longer than the first segment', () => {
		// ~166m from the start: past vertex 1 (~111m) and onto segment 1→2.
		const next = advanceAlongRoute(route, { lat: 45.75, lon: 4.85 }, 166)

		expect(next.arrived).toBe(false)
		expect(next.lat).toBeGreaterThan(45.751)
		expect(next.lat).toBeLessThan(45.752)
	})

	it('reports arrived once the remaining route is shorter than the step', () => {
		// Near the end, stepping past it.
		const next = advanceAlongRoute(route, { lat: 45.7518, lon: 4.85 }, 500)

		expect(next.arrived).toBe(true)
		// Holds at the final vertex.
		expect(next.lat).toBeCloseTo(45.752, 4)
		expect(next.lon).toBeCloseTo(4.85, 4)
	})
})

describe('boundedRandomWalk', () => {
	const spawn = { lat: 45.75, lon: 4.85 }

	it('advances about deltaMeters each tick', () => {
		const next = boundedRandomWalk({
			position: spawn,
			heading: 90,
			deltaMeters: 40,
			spawn,
			radiusMeters: 2000,
			random: () => 0.5, // no turn
		})
		expect(haversineDistanceMeters(spawn, next)).toBeCloseTo(40, -1)
	})

	it('steers back toward spawn once outside the bound', () => {
		// 3km due east of spawn, past a 2km radius → heading should point back west (~270°).
		const far = { lat: 45.75, lon: 4.85 + 3000 / (111_320 * Math.cos((45.75 * Math.PI) / 180)) }
		const next = boundedRandomWalk({
			position: far,
			heading: 90, // currently heading further away (east)
			deltaMeters: 50,
			spawn,
			radiusMeters: 2000,
			random: () => 0.5, // no jitter
		})
		expect(next.heading).toBeCloseTo(270, 0)
		// And it moved closer to spawn than it was.
		expect(haversineDistanceMeters(spawn, next)).toBeLessThan(haversineDistanceMeters(spawn, far))
	})

	it('stays within a small multiple of the radius over many ticks', () => {
		let state = { lat: spawn.lat, lon: spawn.lon, heading: 0 }
		let seed = 1
		// A crude deterministic PRNG so the walk is reproducible.
		const random = () => {
			seed = (seed * 1103515245 + 12345) & 0x7fffffff
			return seed / 0x7fffffff
		}
		let maxDistance = 0
		for (let i = 0; i < 500; i++) {
			state = {
				...boundedRandomWalk({
					position: state,
					heading: state.heading,
					deltaMeters: 30,
					spawn,
					radiusMeters: 2000,
					random,
				}),
			}
			maxDistance = Math.max(maxDistance, haversineDistanceMeters(spawn, state))
		}
		// Never runs away: the steer-back keeps it near the bound, not diverging.
		expect(maxDistance).toBeLessThan(2500)
	})
})
