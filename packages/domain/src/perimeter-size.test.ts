import { describe, expect, it } from 'vitest'

import { perimeterSizeKm, roundKm } from './perimeter-size'

describe('perimeterSizeKm', () => {
	it('measures the perimeter east-west and north-south', () => {
		const die = { west: 5.3, south: 44.7, east: 5.46, north: 44.81 }
		expect(perimeterSizeKm(die)).toEqual({ width: 13, height: 12 })
	})

	it('keeps one decimal under 10 km', () => {
		expect(perimeterSizeKm({ west: 5.3, south: 44.7, east: 5.32, north: 44.71 })).toEqual({
			width: 1.6,
			height: 1.1,
		})
	})
})

describe('roundKm', () => {
	it('rounds to the kilometre from 10 km, to a tenth below', () => {
		expect(roundKm(12_600)).toBe(13)
		expect(roundKm(4_340)).toBe(4.3)
		expect(roundKm(9_960)).toBe(10)
	})
})
