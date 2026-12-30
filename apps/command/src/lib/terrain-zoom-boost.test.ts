import { describe, expect, it } from 'vitest'

import { terrainZoomBoost } from './terrain-zoom-boost'

describe('terrainZoomBoost', () => {
	it.each([
		[5, 12],
		[6, 12],
		[8.5, Math.sqrt(12)],
		[11, 1],
		[16, 1],
	])('at zoom %d multiplies the relief by %d', (zoom, boost) => {
		expect(terrainZoomBoost(zoom)).toBeCloseTo(boost, 6)
	})

	it('only ever shrinks while zooming in, so the relief never jumps', () => {
		let previous = terrainZoomBoost(4)
		for (let zoom = 4; zoom <= 12; zoom += 0.01) {
			const boost = terrainZoomBoost(zoom)
			expect(boost).toBeLessThanOrEqual(previous)
			expect(previous / boost).toBeLessThan(1.01)
			previous = boost
		}
	})
})
