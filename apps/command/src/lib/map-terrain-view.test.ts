import { describe, expect, it, vi } from 'vitest'

import { keepBearingWhenFraming, nextBearing } from './map-terrain-view'

describe('nextBearing', () => {
	it('turns by steps of 45° from north, left lowering the bearing', () => {
		expect(nextBearing(0, 'left')).toBe(-45)
		expect(nextBearing(0, 'right')).toBe(45)
		expect(nextBearing(45, 'right')).toBe(90)
	})

	it('a map turned by hand goes to the next step, not 45° further', () => {
		expect(nextBearing(10, 'right')).toBe(45)
		expect(nextBearing(10, 'left')).toBe(0)
		expect(nextBearing(44.999, 'right')).toBe(90)
	})

	it('wraps around south', () => {
		expect(nextBearing(180, 'right')).toBe(-135)
		expect(nextBearing(-180, 'left')).toBe(135)
	})
})

describe('keepBearingWhenFraming', () => {
	it('frames with the bearing on screen, unless the caller names one', () => {
		const cameraForBounds = vi.fn((_bounds: unknown, _options?: unknown) => undefined)
		const map = { cameraForBounds, getBearing: () => 45 }
		const undo = keepBearingWhenFraming(
			map as unknown as Parameters<typeof keepBearingWhenFraming>[0],
		)
		map.cameraForBounds([0, 0, 1, 1], { padding: 10 })
		expect(cameraForBounds).toHaveBeenLastCalledWith([0, 0, 1, 1], { bearing: 45, padding: 10 })
		map.cameraForBounds([0, 0, 1, 1], { bearing: 0 })
		expect(cameraForBounds).toHaveBeenLastCalledWith([0, 0, 1, 1], { bearing: 0 })
		undo()
		expect(map.cameraForBounds).toBe(cameraForBounds)
	})
})
