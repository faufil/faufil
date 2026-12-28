import { describe, expect, it } from 'vitest'

import { isPositionEstimable } from './position-estimate'
import {
	positionEstimateMinutesByProfile,
	positionEstimatePolicySchema,
	resolvePositionEstimateMinutes,
} from './position-estimate-policy'

const NOW = new Date('2026-12-24T12:00:00Z')
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000)

describe('resolvePositionEstimateMinutes', () => {
	it('gives 60 and 180 when the Organisation never set them, or there is none', () => {
		const defaults = { vehicleMinutes: 60, pedestrianMinutes: 180 }
		expect(resolvePositionEstimateMinutes(null)).toEqual(defaults)
		expect(
			resolvePositionEstimateMinutes({
				estimateVehicleMinutes: null,
				estimatePedestrianMinutes: null,
			}),
		).toEqual(defaults)
	})

	it('keeps each value the Organisation set', () => {
		expect(
			resolvePositionEstimateMinutes({
				estimateVehicleMinutes: 20,
				estimatePedestrianMinutes: null,
			}),
		).toEqual({ vehicleMinutes: 20, pedestrianMinutes: 180 })
	})
})

describe('positionEstimateMinutesByProfile', () => {
	it('gives boats and drones the vehicles duration', () => {
		expect(positionEstimateMinutesByProfile({ vehicleMinutes: 20, pedestrianMinutes: 30 })).toEqual(
			{
				vehicle: 20,
				heavy_vehicle: 20,
				nautical: 20,
				aerial: 20,
				pedestrian: 30,
			},
		)
	})

	it('stops a pedestrian estimate after 30 minutes when set to 30', () => {
		const maxMinutesByProfile = positionEstimateMinutesByProfile({
			vehicleMinutes: 60,
			pedestrianMinutes: 30,
		})
		const input = {
			profile: 'pedestrian' as const,
			statusCode: null,
			now: NOW,
			maxMinutesByProfile,
		}
		expect(isPositionEstimable({ ...input, lastCapturedAt: minutesAgo(30) })).toBe(true)
		expect(isPositionEstimable({ ...input, lastCapturedAt: minutesAgo(31) })).toBe(false)
	})
})

describe('positionEstimatePolicySchema', () => {
	const parse = (estimateVehicleMinutes: number | null, estimatePedestrianMinutes: number | null) =>
		positionEstimatePolicySchema.safeParse({ estimateVehicleMinutes, estimatePedestrianMinutes })
			.success

	it('accepts 5 to 60 for vehicles and 5 to 300 on foot, and null', () => {
		expect(parse(5, 5)).toBe(true)
		expect(parse(60, 300)).toBe(true)
		expect(parse(null, null)).toBe(true)
	})

	it('refuses values out of bounds or not whole minutes', () => {
		expect(parse(4, null)).toBe(false)
		expect(parse(61, null)).toBe(false)
		expect(parse(null, 301)).toBe(false)
		expect(parse(null, 4)).toBe(false)
		expect(parse(10.5, null)).toBe(false)
	})
})
