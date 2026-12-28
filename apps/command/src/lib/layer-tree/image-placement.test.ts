import { describe, expect, it } from 'vitest'

import {
	type ImagePlacement,
	containsPoint,
	fromMercator,
	initialPlacement,
	placementCorners,
	placementFromCorners,
	rotateTowards,
	rotationHandle,
	scaleFromCorner,
	toMercator,
	translatePlacement,
} from './image-placement'

const square: ImagePlacement = { center: [0.5, 0.5], width: 0.2, height: 0.1, angle: 0 }

function close(actual: number[], expected: number[], digits = 9) {
	actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index] as number, digits))
}

describe('image placement', () => {
	it('converts between WGS84 and Web Mercator both ways', () => {
		const point: [number, number] = [4.95, 45.8]
		close(fromMercator(toMercator(point)), point)
		close(toMercator([0, 0]), [0.5, 0.5])
	})

	it('gives the corners top-left, top-right, bottom-right, bottom-left', () => {
		const corners = placementCorners(square).map(toMercator)
		close(corners[0] as number[], [0.4, 0.45])
		close(corners[1] as number[], [0.6, 0.45])
		close(corners[2] as number[], [0.6, 0.55])
		close(corners[3] as number[], [0.4, 0.55])
	})

	it('reads back a rotated placement from its saved corners', () => {
		const rotated = { ...square, angle: 0.4 }
		const back = placementFromCorners(placementCorners(rotated))
		close([...back.center, back.width, back.height, back.angle], [0.5, 0.5, 0.2, 0.1, 0.4])
	})

	it('starts at the centre of the view, keeping the image ratio', () => {
		const placement = initialPlacement({ center: [0.5, 0.5], width: 0.1, height: 0.1 }, 2000, 1000)
		expect(placement.center).toEqual([0.5, 0.5])
		expect(placement.height / placement.width).toBeCloseTo(0.5)
		expect(placement.width).toBeLessThanOrEqual(0.1)
	})

	it('fits a tall image inside the view height', () => {
		const placement = initialPlacement({ center: [0.5, 0.5], width: 0.2, height: 0.1 }, 1000, 4000)
		expect(placement.height).toBeLessThanOrEqual(0.1)
		expect(placement.height / placement.width).toBeCloseTo(4)
	})

	it('moves by a delta', () => {
		expect(translatePlacement(square, [0.01, -0.02]).center).toEqual([0.51, 0.48])
	})

	it('scales from a corner while the opposite corner stays put, ratio kept', () => {
		const rotated = { ...square, angle: 0.3 }
		const before = placementCorners(rotated).map(toMercator)
		const bottomRight = before[2] as [number, number]
		const topLeft = before[0] as [number, number]
		// Pull the bottom-right corner 50% further along the diagonal.
		const pulled: [number, number] = [
			topLeft[0] + (bottomRight[0] - topLeft[0]) * 1.5,
			topLeft[1] + (bottomRight[1] - topLeft[1]) * 1.5,
		]
		const scaled = scaleFromCorner(rotated, 2, pulled)
		const after = placementCorners(scaled).map(toMercator)
		close(after[0] as number[], topLeft)
		close(after[2] as number[], pulled)
		expect(scaled.width).toBeCloseTo(0.3)
		expect(scaled.height).toBeCloseTo(0.15)
		expect(scaled.angle).toBe(0.3)
	})

	it('never scales below a sliver, even pulled past the opposite corner', () => {
		const scaled = scaleFromCorner(square, 2, [0.1, 0.1])
		expect(scaled.width).toBeGreaterThan(0)
		expect(scaled.height).toBeGreaterThan(0)
	})

	it('turns so the handle points at the pointer', () => {
		// The handle sits above the top edge: pulling it to the right turns a quarter clockwise.
		const turned = rotateTowards(square, [0.9, 0.5])
		expect(turned.angle).toBeCloseTo(Math.PI / 2)
		const handle = toMercator(rotationHandle(turned))
		expect(handle[0]).toBeGreaterThan(0.5)
		expect(handle[1]).toBeCloseTo(0.5)
	})

	it('knows whether a point falls on the image', () => {
		expect(containsPoint(square, [0.55, 0.52])).toBe(true)
		expect(containsPoint(square, [0.55, 0.58])).toBe(false)
		// Turned a quarter, the wide image becomes tall.
		const turned = { ...square, angle: Math.PI / 2 }
		expect(containsPoint(turned, [0.5, 0.58])).toBe(true)
		expect(containsPoint(turned, [0.58, 0.5])).toBe(false)
	})
})
