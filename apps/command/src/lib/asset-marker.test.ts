import { describe, expect, it } from 'vitest'

import { assetMarkerOrientation, formatSpeedKmh, normalizeAngle, speedLabel } from './asset-marker'

describe('formatSpeedKmh', () => {
	it('converts m/s to a rounded km/h value', () => {
		expect(formatSpeedKmh(10)).toBe(36) // 10 m/s = 36 km/h
		expect(formatSpeedKmh(3.5)).toBe(13) // 3.5 * 3.6 = 12.6 -> 13
	})

	it('returns 0 for a stationary reading, not null', () => {
		expect(formatSpeedKmh(0)).toBe(0)
	})

	it('returns null when no reading has ever been captured', () => {
		expect(formatSpeedKmh(null)).toBeNull()
	})
})

describe('assetMarkerOrientation', () => {
	it('renders the round marker with no rotation when the cap is unknown', () => {
		expect(assetMarkerOrientation(null, 0)).toEqual({ shape: 'circle', rotation: null })
		// A camera rotation doesn't change that — there's still nothing to point.
		expect(assetMarkerOrientation(null, 90)).toEqual({ shape: 'circle', rotation: null })
	})

	it('renders the teardrop nose straight up when the cap matches a north-up camera', () => {
		expect(assetMarkerOrientation(90, 0)).toEqual({ shape: 'teardrop', rotation: 90 })
	})

	it('rotation is screen-relative: subtracts the camera bearing from the cap', () => {
		// A 90deg cap under a camera already rotated to bearing 90 points straight up
		// on screen — the nose tracks the real-world direction, not the raw cap number.
		expect(assetMarkerOrientation(90, 90)).toEqual({ shape: 'teardrop', rotation: 0 })
	})

	it('crossing due north stays a short rotation, not the long way round', () => {
		// Both sides of a 350deg -> 10deg cap crossing normalize close to 0, so a CSS
		// transition between them is a 20deg step rather than a 340deg spin.
		const before = assetMarkerOrientation(350, 0).rotation
		const after = assetMarkerOrientation(10, 0).rotation
		expect(before).toBe(-10)
		expect(after).toBe(10)
		expect((after as number) - (before as number)).toBe(20)
	})
})

describe('normalizeAngle', () => {
	it('leaves an angle already within (-180, 180] unchanged', () => {
		expect(normalizeAngle(0)).toBe(0)
		expect(normalizeAngle(90)).toBe(90)
		expect(normalizeAngle(-90)).toBe(-90)
		expect(normalizeAngle(180)).toBe(180)
	})

	it('wraps a large positive angle to its shortest negative equivalent', () => {
		expect(normalizeAngle(340)).toBe(-20)
		expect(normalizeAngle(350)).toBe(-10)
	})

	it('wraps a large negative angle to its shortest positive equivalent', () => {
		expect(normalizeAngle(-340)).toBe(20)
	})
})

describe('speedLabel', () => {
	// A fake `t` echoing the key + any interpolated value, so the branch chosen is visible
	// without pulling in i18n.
	const t = (key: string, options?: Record<string, unknown>): string =>
		options && 'speed' in options ? `${key}:${options.speed}` : key

	it('reads « Immobile » for a stationary 0 km/h', () => {
		expect(speedLabel(t, 0)).toBe('workspace.equipes.assetStationary')
	})

	it('reads « N km/h » for a moving value', () => {
		expect(speedLabel(t, 13)).toBe('workspace.equipes.assetSpeed:13')
	})

	it('returns null (shows nothing) for an unknown speed', () => {
		expect(speedLabel(t, null)).toBeNull()
	})
})
