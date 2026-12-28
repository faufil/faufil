import { describe, expect, it } from 'vitest'

import {
	lagFraction,
	outingMark,
	pointAt,
	pointRange,
	thinOut,
	timeTicks,
	timeToX,
	xToTime,
	zoomFor,
	zoomWindow,
} from './phone-replay-timeline'
import type { ReplayViewPoint } from './phone-replay-view'

// The timeline of a replayed Suivi. Times are local, as the page shows them.
const MIN = 60_000
const at = (h: number, m = 0, s = 0) => new Date(2026, 11, 26, h, m, s).getTime()

function point(capturedAt: number, lagSeconds: number): ReplayViewPoint {
	return {
		lat: 45,
		lon: 6,
		accuracy: 8,
		speed: null,
		heading: null,
		batteryLevel: 80,
		capturedAt,
		receivedAt: capturedAt + lagSeconds * 1000,
		lagSeconds,
	}
}

const span = { from: at(8, 32), to: at(12, 42) }

describe('zoomWindow', () => {
	it('shows the whole Suivi for « Tout », or when it is shorter than the zoom', () => {
		expect(zoomWindow(span, 'all', at(10))).toEqual(span)
		const short = { from: at(9), to: at(9, 10) }
		expect(zoomWindow(short, 'quarter', at(9, 5))).toEqual(short)
	})

	it('centres an hour on the cursor, and stays inside the Suivi', () => {
		expect(zoomWindow(span, 'hour', at(10))).toEqual({ from: at(9, 30), to: at(10, 30) })
		expect(zoomWindow(span, 'hour', at(8, 40))).toEqual({ from: at(8, 32), to: at(9, 32) })
		expect(zoomWindow(span, 'quarter', at(12, 40))).toEqual({ from: at(12, 27), to: at(12, 42) })
	})

	it('picks the narrowest zoom that holds an episode', () => {
		expect(zoomFor(9 * MIN)).toBe('quarter')
		expect(zoomFor(37 * MIN)).toBe('hour')
		expect(zoomFor(3 * 60 * MIN)).toBe('all')
	})
})

describe('scales', () => {
	it('turns a time into a pixel and back, clamped to the row', () => {
		const window = { from: at(9), to: at(10) }
		expect(timeToX(window, 600, at(9, 30))).toBe(300)
		expect(xToTime(window, 600, 300)).toBe(at(9, 30))
		expect(xToTime(window, 600, -20)).toBe(at(9))
		expect(xToTime(window, 600, 900)).toBe(at(10))
	})

	it('reads the delay on a log scale from 1 s to 1 h', () => {
		expect(lagFraction(0.3)).toBe(0)
		expect(lagFraction(1)).toBe(0)
		expect(lagFraction(60)).toBeCloseTo(0.5, 5)
		expect(lagFraction(3600)).toBe(1)
		expect(lagFraction(7200)).toBe(1)
	})

	it('puts ticks on round local times', () => {
		expect(timeTicks(span)).toEqual([
			at(9),
			at(9, 30),
			at(10),
			at(10, 30),
			at(11),
			at(11, 30),
			at(12),
			at(12, 30),
		])
		expect(timeTicks({ from: at(10, 3), to: at(10, 18) })).toEqual([
			at(10, 4),
			at(10, 6),
			at(10, 8),
			at(10, 10),
			at(10, 12),
			at(10, 14),
			at(10, 16),
			at(10, 18),
		])
	})
})

describe('points', () => {
	const points = [0, 1, 2, 3, 10, 11].map((minutes) => point(at(9, minutes), 2))

	it('finds the points captured in the window', () => {
		expect(pointRange(points, { from: at(9, 1), to: at(9, 3) })).toEqual([1, 4])
		expect(pointRange(points, { from: at(9, 0, 30), to: at(9, 2, 30) })).toEqual([1, 3])
		expect(pointRange(points, { from: at(9, 4), to: at(9, 9) })).toEqual([4, 4])
		expect(pointRange([], span)).toEqual([0, 0])
	})

	it('reads the nearest point, and none in a gap', () => {
		expect(pointAt(points, at(9, 2, 20))?.capturedAt).toBe(at(9, 2))
		expect(pointAt(points, at(9, 6, 30))).toBeNull()
		expect(pointAt([], at(9))).toBeNull()
	})

	it('thins a long line out to about two points a pixel, keeping the last', () => {
		const many = Array.from({ length: 20_000 }, (_, i) => i)
		const thin = thinOut(many, 1000)
		expect(thin.length).toBeLessThanOrEqual(2001)
		expect(thin.at(-1)).toBe(19_999)
		expect(thinOut([1, 2, 3], 1000)).toEqual([1, 2, 3])
	})
})

describe('outingMark', () => {
	const checkIn = (captured: number, received = captured) => ({
		capturedAt: new Date(captured),
		receivedAt: new Date(received).toISOString(),
	})

	it('flags a Check-in received past its deadline and grace, and counts the next from it', () => {
		const mark = outingMark(
			{
				startedAt: new Date(at(9)).toISOString(),
				plannedEndAt: new Date(at(13)).toISOString(),
				endedAt: null,
				checkInIntervalMinutes: 60,
				graceMinutes: 5,
				// Made at 10:58 without network, received at 11:10.
				checkIns: [checkIn(at(10, 3)), checkIn(at(10, 58), at(11, 10)), checkIn(at(12, 9))],
			},
			at(12, 42),
		)
		expect(mark).toEqual({
			from: at(9),
			to: at(12, 42),
			checkIns: [
				{ at: at(10, 3), lateSeconds: null },
				{ at: at(10, 58), lateSeconds: 7 * 60 },
				{ at: at(12, 9), lateSeconds: null },
			],
		})
	})

	it('caps a deadline at the planned end while it is ahead', () => {
		const mark = outingMark(
			{
				startedAt: new Date(at(9)),
				plannedEndAt: new Date(at(9, 30)),
				endedAt: new Date(at(10, 40)),
				checkInIntervalMinutes: 60,
				graceMinutes: 0,
				checkIns: [checkIn(at(9, 40)), checkIn(at(10, 35))],
			},
			at(12),
		)
		expect(mark.to).toBe(at(10, 40))
		expect(mark.checkIns.map((c) => c.lateSeconds)).toEqual([10 * 60, null])
	})
})
