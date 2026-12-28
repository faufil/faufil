import { describe, expect, it } from 'vitest'

import { defaultSpawnCenter, parseSpawnRadius } from './fake-moyens-center'

describe('defaultSpawnCenter', () => {
	const perimeter = { west: 4.8, south: 45.7, east: 4.9, north: 45.8 }

	it('is the middle of the Périmètre', () => {
		const center = defaultSpawnCenter({ perimeter, points: [{ lat: 0, lon: 0 }] })
		expect(center?.lat).toBeCloseTo(45.75)
		expect(center?.lon).toBeCloseTo(4.85)
	})

	it('is the middle of the POI without a Périmètre', () => {
		const center = defaultSpawnCenter({
			perimeter: null,
			points: [
				{ lat: 43.6, lon: 1.4 },
				{ lat: 43.8, lon: 1.6 },
			],
		})
		expect(center?.lat).toBeCloseTo(43.7)
		expect(center?.lon).toBeCloseTo(1.5)
	})

	it('is the single POI', () => {
		expect(defaultSpawnCenter({ perimeter: null, points: [{ lat: 43.6, lon: 1.4 }] })).toEqual({
			lat: 43.6,
			lon: 1.4,
		})
	})

	it('is unknown with neither', () => {
		expect(defaultSpawnCenter({ perimeter: undefined, points: [] })).toBeNull()
	})
})

describe('parseSpawnRadius', () => {
	it('reads a radius within the bounds', () => {
		expect(parseSpawnRadius('1000')).toBe(1000)
	})
	it('refuses zero, too large or unreadable', () => {
		expect(parseSpawnRadius('0')).toBeNull()
		expect(parseSpawnRadius('50001')).toBeNull()
		expect(parseSpawnRadius('abc')).toBeNull()
		expect(parseSpawnRadius(' ')).toBeNull()
	})
})
