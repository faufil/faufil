import { describe, expect, it } from 'vitest'

import { perimeterToRectangleRing, ringToPerimeter } from './perimeter-geometry'

describe('perimeterToRectangleRing', () => {
	it('builds a closed 5-point ring, first and last point identical', () => {
		const ring = perimeterToRectangleRing({ west: 4.8, south: 45.7, east: 5.0, north: 45.9 })
		expect(ring).toEqual([
			[4.8, 45.7],
			[5.0, 45.7],
			[5.0, 45.9],
			[4.8, 45.9],
			[4.8, 45.7],
		])
		expect(ring[0]).toEqual(ring[ring.length - 1])
	})
})

describe('ringToPerimeter', () => {
	it('round-trips through perimeterToRectangleRing', () => {
		const perimeter = { west: 4.8, south: 45.7, east: 5.0, north: 45.9 }
		expect(ringToPerimeter(perimeterToRectangleRing(perimeter))).toEqual(perimeter)
	})

	it('is null for an empty ring — nothing to derive a Périmètre from', () => {
		expect(ringToPerimeter([])).toBeNull()
	})

	it('derives bounds from the min/max of every vertex, not point order — tolerant of a rectangle dragged out of axis-aligned order', () => {
		const perimeter = ringToPerimeter([
			[5.0, 45.9],
			[4.8, 45.7],
			[5.0, 45.7],
			[4.8, 45.9],
			[5.0, 45.9],
		])
		expect(perimeter).toEqual({ west: 4.8, south: 45.7, east: 5.0, north: 45.9 })
	})
})
