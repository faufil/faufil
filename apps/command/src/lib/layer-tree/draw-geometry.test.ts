import { describe, expect, it } from 'vitest'

import { polygonAreaHectares, ringSelfIntersects, validateDrawnGeometry } from './draw-geometry'

type Ring = [number, number][]

// ~0.001° ≈ 111 m at the equator, so this square is about 1.23 ha.
const square: Ring = [
	[0, 0],
	[0.001, 0],
	[0.001, 0.001],
	[0, 0.001],
	[0, 0],
]

const bowtie: Ring = [
	[0, 0],
	[0.001, 0.001],
	[0.001, 0],
	[0, 0.001],
	[0, 0],
]

describe('ringSelfIntersects', () => {
	it('accepts a simple ring', () => {
		expect(ringSelfIntersects(square)).toBe(false)
	})

	it('refuses a bowtie', () => {
		expect(ringSelfIntersects(bowtie)).toBe(true)
	})

	it('accepts a concave ring', () => {
		const concave: Ring = [
			[0, 0],
			[4, 0],
			[4, 4],
			[2, 1],
			[0, 4],
			[0, 0],
		]
		expect(ringSelfIntersects(concave)).toBe(false)
	})
})

describe('polygonAreaHectares', () => {
	it('is about 1.2 ha for a 111 m square', () => {
		const area = polygonAreaHectares(square)
		expect(area).toBeGreaterThan(1.1)
		expect(area).toBeLessThan(1.3)
	})

	it('is zero for a ring with fewer than three distinct points', () => {
		const flat: Ring = [
			[0, 0],
			[1, 1],
			[0, 0],
		]
		expect(polygonAreaHectares(flat)).toBe(0)
	})
})

describe('validateDrawnGeometry', () => {
	it('refuses a self-crossing polygon with a reason', () => {
		const result = validateDrawnGeometry({ type: 'Polygon', coordinates: [bowtie] })
		expect(result).toEqual({ ok: false, reason: 'selfIntersecting' })
	})

	it('accepts a simple polygon, a line and a point', () => {
		expect(validateDrawnGeometry({ type: 'Polygon', coordinates: [square] }).ok).toBe(true)
		expect(
			validateDrawnGeometry({
				type: 'LineString',
				coordinates: [
					[0, 0],
					[1, 1],
				],
			}).ok,
		).toBe(true)
		expect(validateDrawnGeometry({ type: 'Point', coordinates: [1, 1] }).ok).toBe(true)
	})
})
