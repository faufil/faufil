import { describe, expect, it } from 'vitest'

import { climbAlong, hasKnownElevation, slopeAdjustedDurationSeconds } from './walking-duration'

describe('climbAlong', () => {
	it('adds up the climbs and the descents', () => {
		expect(climbAlong([100, 150, 120, 200])).toEqual({ ascentMeters: 130, descentMeters: 30 })
	})

	it('ignores changes under 5 m, even many of them', () => {
		expect(climbAlong([100, 103, 99, 102, 98, 101])).toEqual({
			ascentMeters: 0,
			descentMeters: 0,
		})
	})

	it('counts a slow climb once it reaches 5 m', () => {
		expect(climbAlong([100, 102, 104, 106, 108, 110, 112])).toEqual({
			ascentMeters: 12,
			descentMeters: 0,
		})
	})

	it('has no climb with fewer than two points', () => {
		expect(climbAlong([])).toEqual({ ascentMeters: 0, descentMeters: 0 })
		expect(climbAlong([300])).toEqual({ ascentMeters: 0, descentMeters: 0 })
	})
})

describe('hasKnownElevation', () => {
	it('is false when every altitude is 0: ORS had no relief', () => {
		expect(hasKnownElevation([0, 0, 0])).toBe(false)
		expect(hasKnownElevation([])).toBe(false)
	})

	it('is true as soon as one altitude is not 0', () => {
		expect(hasKnownElevation([0, 0, 2])).toBe(true)
	})
})

describe('slopeAdjustedDurationSeconds', () => {
	const hour = 3_600

	it('keeps ORS time on flat ground', () => {
		expect(
			slopeAdjustedDurationSeconds('pedestrian', 2 * hour, { ascentMeters: 0, descentMeters: 0 }),
		).toBe(2 * hour)
	})

	it('adds half the slope time when the flat time is longer', () => {
		// 300 m up = 1 h of slope, 2 h on the flat: 2 h + 30 min.
		expect(
			slopeAdjustedDurationSeconds('pedestrian', 2 * hour, { ascentMeters: 300, descentMeters: 0 }),
		).toBe(2.5 * hour)
	})

	it('takes the slope time plus half the flat time when the climb is steep', () => {
		// 900 m up = 3 h, 1 h on the flat: 3 h + 30 min.
		expect(
			slopeAdjustedDurationSeconds('pedestrian', hour, { ascentMeters: 900, descentMeters: 0 }),
		).toBe(3.5 * hour)
	})

	it('counts the descent at 500 m per hour', () => {
		// 1000 m down = 2 h, 1 h on the flat: 2 h + 30 min.
		expect(
			slopeAdjustedDurationSeconds('pedestrian', hour, { ascentMeters: 0, descentMeters: 1000 }),
		).toBe(2.5 * hour)
	})

	it('keeps ORS time when the relief is unknown', () => {
		expect(slopeAdjustedDurationSeconds('pedestrian', hour, null)).toBe(hour)
	})

	it('never corrects a vehicle', () => {
		const climb = { ascentMeters: 900, descentMeters: 900 }
		expect(slopeAdjustedDurationSeconds('vehicle', hour, climb)).toBe(hour)
		expect(slopeAdjustedDurationSeconds('heavy_vehicle', hour, climb)).toBe(hour)
	})

	it('has no duration when ORS gave none', () => {
		expect(
			slopeAdjustedDurationSeconds('pedestrian', null, { ascentMeters: 300, descentMeters: 0 }),
		).toBeNull()
	})
})
