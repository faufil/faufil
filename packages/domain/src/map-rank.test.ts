import { describe, expect, it } from 'vitest'

import { rankByDistance } from './map-rank'

describe('rankByDistance', () => {
	const here = { lat: 45.75, lon: 4.85 }
	const far = { id: 'far', name: 'Alpha', lat: 45.8, lon: 4.85 }
	const near = { id: 'near', name: 'Zoulou', lat: 45.751, lon: 4.85 }
	const mid = { id: 'mid', name: 'école', lat: 45.76, lon: 4.85 }

	it('puts the nearest first and gives each its distance', () => {
		const ranked = rankByDistance([far, near, mid], here, 8, 'fr')
		expect(ranked.map((r) => r.item.id)).toEqual(['near', 'mid', 'far'])
		expect(ranked[0].distanceMeters).toBeCloseTo(111, 0)
	})

	it('without a position, sorts by name and gives no distance', () => {
		const ranked = rankByDistance([near, far, mid], null, 8, 'fr')
		expect(ranked.map((r) => r.item.id)).toEqual(['far', 'mid', 'near'])
		expect(ranked.every((r) => r.distanceMeters === null)).toBe(true)
	})

	it('caps after ranking, so the nearest survive the cap', () => {
		expect(rankByDistance([far, mid, near], here, 1, 'fr').map((r) => r.item.id)).toEqual(['near'])
	})
})
