import { describe, expect, it } from 'vitest'

import { aimSpot, spotObstacles } from './measure-spots'

describe('aimSpot', () => {
	it('puts the next leg value halfway from the last point to the middle of the map', () => {
		expect(aimSpot({ lon: 5.3, lat: 44.7 }, { lng: 5.5, lat: 44.9 })).toEqual([
			{ lon: 5.4, lat: 44.8 },
		])
	})

	it('makes that value an obstacle for the names', () => {
		const [box] = spotObstacles(aimSpot({ lon: 0, lat: 0 }, { lng: 2, lat: 2 }), () => ({
			x: 10,
			y: 20,
		}))
		expect(box).toEqual({ x: 10, y: 20, width: 64, height: 22 })
	})
})
