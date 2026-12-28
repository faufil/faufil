import { describe, expect, it } from 'vitest'

import {
	MINUTE_MS,
	scrubRate,
	scrubStep,
	snapToMinute,
	statusSegmentAt,
	timeAtX,
} from './phone-replay-scrub'

const FROM = Date.UTC(2026, 11, 26, 9, 11, 0)
const TO = FROM + 5 * 60 * MINUTE_MS // a 5 h Operation
const track = { left: 20, width: 300 }

describe('timeAtX', () => {
	it('reads the time under the finger, clamped to the track', () => {
		expect(timeAtX(20, track, FROM, TO)).toBe(FROM)
		expect(timeAtX(320, track, FROM, TO)).toBe(TO)
		expect(timeAtX(170, track, FROM, TO)).toBe(FROM + 150 * MINUTE_MS)
		expect(timeAtX(-40, track, FROM, TO)).toBe(FROM)
		expect(timeAtX(900, track, FROM, TO)).toBe(TO)
	})
})

describe('snapToMinute', () => {
	it('rounds to the nearest whole minute inside the bounds', () => {
		expect(snapToMinute(FROM + 29_000, FROM, TO)).toBe(FROM)
		expect(snapToMinute(FROM + 31_000, FROM, TO)).toBe(FROM + MINUTE_MS)
		expect(snapToMinute(TO + MINUTE_MS, FROM, TO)).toBe(TO)
		expect(snapToMinute(FROM - MINUTE_MS, FROM, TO)).toBe(FROM)
	})

	it('keeps the live edge reachable when it is not on a whole minute', () => {
		const to = TO + 20_000
		expect(snapToMinute(to, FROM, to)).toBe(to)
	})
})

describe('scrubRate', () => {
	it('follows the finger on the track, slows down as it rises above it', () => {
		expect(scrubRate(0)).toBe(1)
		expect(scrubRate(30)).toBe(1)
		expect(scrubRate(-30)).toBe(1) // below the track: the bar's own bottom
		expect(scrubRate(80)).toBe(0.25)
		expect(scrubRate(200)).toBe(0.0625)
	})
})

describe('scrubStep', () => {
	it('moves as far as the finger on the track', () => {
		const next = scrubStep({ time: FROM, dx: 60, rise: 0, width: 300, from: FROM, to: TO })
		expect(next).toBe(FROM + 60 * MINUTE_MS)
	})

	it('reaches a single minute with a finger raised high', () => {
		// 300 px for 300 min: 1 px a minute on the track, 16 px a minute raised high.
		const next = scrubStep({ time: FROM, dx: 16, rise: 200, width: 300, from: FROM, to: TO })
		expect(next).toBe(FROM + MINUTE_MS)
	})

	it('stays inside the bounds', () => {
		expect(scrubStep({ time: TO, dx: 50, rise: 0, width: 300, from: FROM, to: TO })).toBe(TO)
		expect(scrubStep({ time: FROM, dx: -50, rise: 0, width: 300, from: FROM, to: TO })).toBe(FROM)
	})
})

describe('statusSegmentAt', () => {
	const a = { status: { statusId: 'a', code: 'available', label: null } }
	const b = { status: { statusId: 'b', code: 'en_route', label: null } }
	const segments = [
		{ ...a, startedAt: new Date(FROM), endedAt: new Date(FROM + 10 * MINUTE_MS) },
		{ ...b, startedAt: new Date(FROM + 10 * MINUTE_MS), endedAt: null },
	]

	it('returns the status that covers the instant', () => {
		expect(statusSegmentAt(segments, FROM + MINUTE_MS)?.status?.statusId).toBe('a')
		expect(statusSegmentAt(segments, FROM + 10 * MINUTE_MS)?.status?.statusId).toBe('b')
		expect(statusSegmentAt(segments, TO)?.status?.statusId).toBe('b')
	})

	it('returns nothing before the first status', () => {
		expect(statusSegmentAt(segments, FROM - MINUTE_MS)).toBeNull()
	})
})
