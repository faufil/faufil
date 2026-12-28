import { describe, expect, it } from 'vitest'

import { firstPointWithinRadius } from './arrival-point'

const TARGET = { lat: 48.85, lon: 2.35 }
const FAR = { lat: 48.852, lon: 2.35 }
const start = new Date('2026-12-23T10:00:00Z')
const at = (seconds: number) => new Date(start.getTime() + seconds * 1000)

describe('firstPointWithinRadius', () => {
	it('finds a pass in the middle of the batch even when the last point left again', () => {
		const points = [
			{ ...FAR, capturedAt: at(90) },
			{ ...TARGET, capturedAt: at(60) },
			{ ...FAR, capturedAt: at(30) },
		]
		expect(firstPointWithinRadius(points, TARGET, 50, start)?.capturedAt).toEqual(at(60))
	})

	it('takes the earliest of several points inside the radius', () => {
		const points = [
			{ ...TARGET, capturedAt: at(120) },
			{ ...TARGET, capturedAt: at(60) },
		]
		expect(firstPointWithinRadius(points, TARGET, 50, start)?.capturedAt).toEqual(at(60))
	})

	it('ignores a point captured before the dispatch started', () => {
		const points = [
			{ ...TARGET, capturedAt: at(-60) },
			{ ...FAR, capturedAt: at(60) },
		]
		expect(firstPointWithinRadius(points, TARGET, 50, start)).toBeUndefined()
	})
})
