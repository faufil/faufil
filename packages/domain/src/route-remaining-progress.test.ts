import { describe, expect, it } from 'vitest'

import { remainingRouteProgress } from './route-remaining-progress'

// Straight north-south route, two segments of ~111 m each (0.001° of latitude).
const geometry = {
	type: 'LineString' as const,
	coordinates: [
		[4.85, 45.75],
		[4.85, 45.751],
		[4.85, 45.752],
	] as [number, number][],
}
const tenMinutes = { geometry, durationSeconds: 600, distanceMeters: 1000 }
const halfway = { lat: 45.751, lon: 4.85 }
// ~0.0015° of longitude at 45.75° N ≈ 116 m east of the line.
const offRoute = { lat: 45.751, lon: 4.8515 }

describe('remainingRouteProgress', () => {
	// The server's figures froze « 3 min » all the way to the arrival.
	it('shows half the duration halfway along a 10 min route', () => {
		expect(remainingRouteProgress(tenMinutes, halfway)?.duration).toEqual({
			unit: 'minutes',
			minutes: 5,
		})
	})

	it('shows the under-a-minute mention less than 30 s from the end', () => {
		// 2 % of the route left: 12 s of a 10 min route.
		expect(remainingRouteProgress(tenMinutes, { lat: 45.75196, lon: 4.85 })?.duration).toEqual({
			unit: 'lessThanMinute',
		})
	})

	// A straight-line distance next to a route time read « 630 m · 46 min ».
	it('takes the distance and the time from the same share of the route', () => {
		expect(remainingRouteProgress(tenMinutes, halfway)).toMatchObject({
			distanceMeters: 500,
			duration: { unit: 'minutes', minutes: 5 },
		})
	})

	it("keeps the server's figures for a position off the route", () => {
		expect(remainingRouteProgress(tenMinutes, offRoute)).toMatchObject({
			distanceMeters: 1000,
			duration: { unit: 'minutes', minutes: 10 },
		})
	})

	it("keeps the server's figures before the first position", () => {
		expect(remainingRouteProgress(tenMinutes, null)).toMatchObject({
			distanceMeters: 1000,
			duration: { unit: 'minutes', minutes: 10 },
		})
	})

	it("keeps the server's figures without a geometry to measure along", () => {
		const route = { geometry: null, durationSeconds: 600, distanceMeters: 1000 }
		expect(remainingRouteProgress(route, halfway)).toMatchObject({
			distanceMeters: 1000,
			duration: { unit: 'minutes', minutes: 10 },
		})
	})

	it('measures along the line when the server gave no distance', () => {
		const route = { geometry, durationSeconds: 600, distanceMeters: null }
		expect(remainingRouteProgress(route, halfway)?.distanceMeters).toBe(111)
	})

	it('returns null without a route duration, so the caller shows the straight line alone', () => {
		const route = { geometry, durationSeconds: null, distanceMeters: null }
		expect(remainingRouteProgress(route, halfway)).toBeNull()
		expect(remainingRouteProgress(undefined, halfway)).toBeNull()
	})

	it('returns null without a distance to go with the time', () => {
		const route = { geometry: null, durationSeconds: 600, distanceMeters: null }
		expect(remainingRouteProgress(route, halfway)).toBeNull()
	})
})
