import { describe, expect, it } from 'vitest'

import { thinLine } from './layer-line-thin'

describe('thinLine', () => {
	it('leaves a line within the limit as it is', () => {
		const line: [number, number][] = [
			[6, 45],
			[6.1, 45.1],
			[6.2, 45],
		]
		expect(thinLine(line, 5)).toBe(line)
	})

	it('keeps the endpoints and the corners of a long track', () => {
		// Two straight legs of 10 000 points each, meeting at a corner.
		const out: [number, number][] = Array.from({ length: 10_000 }, (_, i) => [6 + i / 10_000, 45])
		const back: [number, number][] = Array.from({ length: 10_000 }, (_, i) => [
			7,
			45 + (i + 1) / 10_000,
		])
		const line = [...out, ...back]
		const thinned = thinLine(line, 5000)
		expect(thinned).toHaveLength(5000)
		expect(thinned[0]).toEqual([6, 45])
		expect(thinned.at(-1)).toEqual([7, 46])
		expect(thinned).toContainEqual([6 + 9999 / 10_000, 45])
		// Still in order along the track.
		const order = thinned.map((position) => line.indexOf(position))
		expect(order).toEqual([...order].sort((a, b) => a - b))
	})

	it('keeps the vertices that stray furthest from the trace', () => {
		const line: [number, number][] = Array.from({ length: 100 }, (_, i) => [
			i / 100,
			i === 40 ? 1 : 0,
		])
		expect(thinLine(line, 3)).toEqual([
			[0, 0],
			[0.4, 1],
			[0.99, 0],
		])
	})
})
