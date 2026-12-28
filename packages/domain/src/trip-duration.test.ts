import { describe, expect, it } from 'vitest'

import { remainingRouteProgress } from './route-remaining-progress'
import { tripDuration } from './trip-duration'

describe('tripDuration — two units for a trip', () => {
	it('reads minutes below an hour, rounded to the minute', () => {
		expect(tripDuration(20)).toEqual({ unit: 'lessThanMinute' })
		expect(tripDuration(23 * 60 + 20)).toEqual({ unit: 'minutes', minutes: 23 })
		expect(tripDuration(59 * 60 + 40)).toEqual({ unit: 'hours', hours: 1 })
	})

	it('keeps the minutes past the hour', () => {
		expect(tripDuration(99 * 60)).toEqual({ unit: 'hoursMinutes', hours: 1, minutes: 39 })
		expect(tripDuration(6 * 3600 + 45 * 60)).toEqual({
			unit: 'hoursMinutes',
			hours: 6,
			minutes: 45,
		})
		expect(tripDuration(6 * 3600)).toEqual({ unit: 'hours', hours: 6 })
	})

	it('never goes below zero', () => {
		expect(tripDuration(-30)).toEqual({ unit: 'lessThanMinute' })
	})
})

describe('remainingRouteProgress — the time left in seconds', () => {
	it('scales the seconds with the share of the route ahead', () => {
		const route = {
			geometry: {
				type: 'LineString' as const,
				coordinates: [
					[5, 45],
					[5, 45.02],
				] as [number, number][],
			},
			durationSeconds: 600,
			distanceMeters: 2000,
		}
		expect(remainingRouteProgress(route, { lat: 45.01, lon: 5 })?.durationSeconds).toBe(300)
		expect(remainingRouteProgress(route, null)?.durationSeconds).toBe(600)
	})
})
