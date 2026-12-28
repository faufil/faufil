import { describe, expect, it } from 'vitest'

import {
	POSITION_ESTIMATE_DEFAULT_MINUTES,
	averageSpeedMetersPerSecond,
	isPositionEstimable,
	reachableAreaCircleRadiusMeters,
	reachableAreaStepMinutes,
} from './position-estimate'

const NOW = new Date('2026-12-23T12:00:00Z')
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000)

describe('POSITION_ESTIMATE_DEFAULT_MINUTES', () => {
	it('is 1 hour for every vehicle-like profile and 3 hours on foot', () => {
		expect(POSITION_ESTIMATE_DEFAULT_MINUTES).toEqual({
			vehicle: 60,
			heavy_vehicle: 60,
			nautical: 60,
			aerial: 60,
			pedestrian: 180,
		})
	})
})

describe('isPositionEstimable', () => {
	const base = { profile: 'pedestrian' as const, statusCode: 'available' as const, now: NOW }

	it('is false while the position is still fresh', () => {
		expect(isPositionEstimable({ ...base, lastCapturedAt: minutesAgo(1) })).toBe(false)
		expect(isPositionEstimable({ ...base, lastCapturedAt: minutesAgo(2) })).toBe(false)
	})

	it('is true once the position is stale and within the profile duration', () => {
		expect(isPositionEstimable({ ...base, lastCapturedAt: minutesAgo(3) })).toBe(true)
		expect(isPositionEstimable({ ...base, lastCapturedAt: minutesAgo(180) })).toBe(true)
	})

	it('is false beyond the profile duration', () => {
		expect(isPositionEstimable({ ...base, lastCapturedAt: minutesAgo(181) })).toBe(false)
		expect(
			isPositionEstimable({ ...base, profile: 'vehicle', lastCapturedAt: minutesAgo(61) }),
		).toBe(false)
	})

	it('is false in Pause or Hors service', () => {
		for (const statusCode of ['unavailable', 'out_of_service'] as const) {
			expect(isPositionEstimable({ ...base, statusCode, lastCapturedAt: minutesAgo(10) })).toBe(
				false,
			)
		}
	})

	it('accepts a custom status (no code) and every other status', () => {
		for (const statusCode of [null, 'available', 'en_route', 'active'] as const) {
			expect(isPositionEstimable({ ...base, statusCode, lastCapturedAt: minutesAgo(10) })).toBe(
				true,
			)
		}
	})

	it('honors durations passed in place of the defaults', () => {
		expect(
			isPositionEstimable({
				...base,
				lastCapturedAt: minutesAgo(40),
				maxMinutesByProfile: { ...POSITION_ESTIMATE_DEFAULT_MINUTES, pedestrian: 30 },
			}),
		).toBe(false)
	})
})

describe('reachableAreaStepMinutes', () => {
	it('rounds up to 5 minutes up to 1 hour', () => {
		expect(reachableAreaStepMinutes(2.5 * 60_000, 180)).toBe(5)
		expect(reachableAreaStepMinutes(18 * 60_000, 180)).toBe(20)
		expect(reachableAreaStepMinutes(20 * 60_000, 180)).toBe(20)
		expect(reachableAreaStepMinutes(59 * 60_000, 180)).toBe(60)
	})

	it('rounds up to 10 minutes past 1 hour', () => {
		expect(reachableAreaStepMinutes(61 * 60_000, 180)).toBe(70)
		expect(reachableAreaStepMinutes(125 * 60_000, 180)).toBe(130)
	})

	it('never exceeds the profile duration', () => {
		expect(reachableAreaStepMinutes(58 * 60_000, 55)).toBe(55)
		expect(reachableAreaStepMinutes(175 * 60_000, 180)).toBe(180)
	})
})

describe('reachableAreaCircleRadiusMeters', () => {
	it('is the last speed times the age', () => {
		expect(reachableAreaCircleRadiusMeters(2, 10 * 60_000)).toBe(1200)
	})

	it('is null without a speed or under 0.5 m/s', () => {
		expect(reachableAreaCircleRadiusMeters(null, 10 * 60_000)).toBeNull()
		expect(reachableAreaCircleRadiusMeters(0.4, 10 * 60_000)).toBeNull()
	})
})

describe('averageSpeedMetersPerSecond', () => {
	// ~1 km per 0.009° of latitude.
	const at = (minutes: number, lat: number) => ({
		lat,
		lon: 2,
		capturedAt: new Date(NOW.getTime() + minutes * 60_000),
	})

	it('counts stops: 10 km in 20 minutes, 5 of them stopped, is 30 km/h', () => {
		const kmPerDegree = 6_371_000 * (Math.PI / 180)
		const tenKm = 10_000 / kmPerDegree
		const points = [at(0, 45), at(7, 45 + tenKm / 2), at(12, 45 + tenKm / 2), at(20, 45 + tenKm)]
		const speed = averageSpeedMetersPerSecond(points, NOW)
		expect(speed).not.toBeNull()
		expect((speed as number) * 3.6).toBeCloseTo(30, 5)
	})

	it('is null under two points', () => {
		expect(averageSpeedMetersPerSecond([at(5, 45)], NOW)).toBeNull()
	})

	it('is null when the trip lasted under 2 minutes', () => {
		expect(averageSpeedMetersPerSecond([at(0, 45), at(1.5, 45.01)], NOW)).toBeNull()
	})

	it('ignores points captured before the dispatch started', () => {
		const points = [at(-30, 44), at(0, 45), at(10, 45.01)]
		const speed = averageSpeedMetersPerSecond(points, NOW) as number
		expect(speed).toBeCloseTo(averageSpeedMetersPerSecond(points.slice(1), NOW) as number, 9)
	})
})
