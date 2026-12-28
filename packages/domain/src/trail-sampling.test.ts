import { describe, expect, it } from 'vitest'

import { isTrailFetchTruncated, sampleTrailHistory } from './trail-sampling'

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE

// Builds `count` rows newest-first, `stepMs` apart, ending `now`.
function rowsNewestFirst(count: number, stepMs: number, now = Date.now()) {
	return Array.from({ length: count }, (_, i) => ({
		capturedAt: new Date(now - i * stepMs),
		i,
	}))
}

describe('sampleTrailHistory', () => {
	it('returns an empty array for no rows', () => {
		expect(sampleTrailHistory([], { windowMs: HOUR, userStepMs: 0, maxPoints: 500 })).toEqual([])
	})

	it('returns points oldest-first (trail draw order)', () => {
		const rows = rowsNewestFirst(5, MINUTE)
		const out = sampleTrailHistory(rows, { windowMs: HOUR, userStepMs: 0, maxPoints: 500 })
		const times = out.map((r) => r.capturedAt.getTime())
		expect(times).toEqual([...times].sort((a, b) => a - b))
		// Newest raw point is preserved as the last (most recent) trail point.
		expect(out.at(-1)?.i).toBe(0)
	})

	it('honors the user smoothing step when it is coarser than the window floor', () => {
		// 60 raw points 1min apart (~1h span); 5-min smoothing -> ~12 points.
		const rows = rowsNewestFirst(60, MINUTE)
		const out = sampleTrailHistory(rows, { windowMs: HOUR, userStepMs: 5 * MINUTE, maxPoints: 500 })
		expect(out.length).toBeLessThanOrEqual(13)
		expect(out.length).toBeGreaterThanOrEqual(11)
		// Consecutive kept points are >= ~5min apart.
		const times = out.map((r) => r.capturedAt.getTime())
		for (let i = 1; i < times.length; i++) {
			expect((times[i] ?? 0) - (times[i - 1] ?? 0)).toBeGreaterThanOrEqual(5 * MINUTE - 1)
		}
	})

	it('spreads points across the WHOLE window even with no user smoothing (regression: 24h no longer truncated)', () => {
		// A dense 24h of raw rows 10s apart (8640 points) with smoothing "none".
		// Without the window-derived floor this would keep only the newest 500
		// (~1.4h); with it, the kept points must span nearly the full 24h.
		const now = Date.now()
		const rows = rowsNewestFirst(8640, 10 * 1000, now)
		const out = sampleTrailHistory(rows, { windowMs: 24 * HOUR, userStepMs: 0, maxPoints: 500 })
		expect(out.length).toBeLessThanOrEqual(500)
		const times = out.map((r) => r.capturedAt.getTime())
		const spanMs = Math.max(...times) - Math.min(...times)
		// Covers well over 23h of the 24h window.
		expect(spanMs).toBeGreaterThan(23 * HOUR)
	})

	it('never exceeds maxPoints', () => {
		const rows = rowsNewestFirst(5000, 5 * 1000)
		const out = sampleTrailHistory(rows, { windowMs: 24 * HOUR, userStepMs: 0, maxPoints: 300 })
		expect(out.length).toBeLessThanOrEqual(300)
	})

	it('keeps everything when rows are already sparser than the effective step', () => {
		// 4 points 10min apart, 1h window, 500 max -> floor step ~7.2s, user 0 ->
		// effective step 7.2s; all 4 are far enough apart to be kept.
		const rows = rowsNewestFirst(4, 10 * MINUTE)
		const out = sampleTrailHistory(rows, { windowMs: HOUR, userStepMs: 0, maxPoints: 500 })
		expect(out).toHaveLength(4)
	})
})

// The bug this column split exists for.
//
// ~300 positions buffered by a device and flushed at once all land within a couple of
// minutes of server time, while covering an hour of real travel. Sampling by the
// processing time threw away everything between the first and last row of the burst;
// sampling by the capture time keeps the journey.
describe('sampleTrailHistory — catch-up burst', () => {
	const HOUR_MS = 60 * 60 * 1000
	const TRIP_START = new Date('2026-08-12T09:00:00Z').getTime()
	// The flush: every row processed inside the same two minutes, an hour after the trip
	// began — exactly what a delayed upload produces.
	const FLUSH_START = TRIP_START + HOUR_MS

	// 300 points spread evenly across the hour actually travelled…
	const burst = Array.from({ length: 300 }, (_, index) => ({
		capturedAt: new Date(TRIP_START + (index * HOUR_MS) / 300),
		// …but all *processed* within two minutes of each other.
		computedAt: new Date(FLUSH_START + (index * 120_000) / 300),
		index,
	})).reverse() // newest-first, the order the query returns

	it('spreads the trail across the whole trip, not the flush window', () => {
		const sampled = sampleTrailHistory(burst, {
			windowMs: HOUR_MS,
			userStepMs: 0,
			maxPoints: 500,
		})

		// Every point survives: the effective step is the window floor (1h/500 ≈ 7.2s)
		// and the capture cadence is 12s, so nothing is squeezed out.
		expect(sampled).toHaveLength(300)
		// And the middle of the trip is there — the part that used to vanish.
		expect(sampled.some((row) => row.index > 100 && row.index < 200)).toBe(true)
	})

	it('keeps the trip ordered oldest-first by capture time', () => {
		const sampled = sampleTrailHistory(burst, { windowMs: HOUR_MS, userStepMs: 0, maxPoints: 50 })

		const times = sampled.map((row) => row.capturedAt.getTime())
		expect(times).toEqual([...times].sort((a, b) => a - b))
		// Spanning the real trip, not the two-minute flush.
		expect(times[times.length - 1] - times[0]).toBeGreaterThan(HOUR_MS / 2)
	})

	// The regression proof: had the sampler kept stepping by the processing time, an
	// hour-wide window over a two-minute flush would collapse to a couple of points.
	it('would have collapsed to a handful of points if stepped by the processing time', () => {
		const byComputedAt = sampleTrailHistory(
			burst.map((row) => ({ ...row, capturedAt: row.computedAt })),
			{ windowMs: HOUR_MS, userStepMs: 0, maxPoints: 500 },
		)

		expect(byComputedAt.length).toBeLessThan(30)
	})

	// Non-regression: prompt reporting, where the two timestamps agree, is unchanged.
	it('is unchanged when reports arrive promptly', () => {
		const prompt = Array.from({ length: 60 }, (_, index) => ({
			capturedAt: new Date(TRIP_START + index * 60_000),
			index,
		})).reverse()

		const sampled = sampleTrailHistory(prompt, {
			windowMs: HOUR_MS,
			userStepMs: 0,
			maxPoints: 500,
		})

		expect(sampled).toHaveLength(60)
		expect(sampled[0]?.index).toBe(0)
	})
})

describe('isTrailFetchTruncated', () => {
	it('is false when the fetch returned fewer rows than the cap allows', () => {
		expect(isTrailFetchTruncated(199, 2, 100)).toBe(false)
	})

	it('is true once the fetch lands exactly on the cap — some rows may be missing', () => {
		expect(isTrailFetchTruncated(200, 2, 100)).toBe(true)
	})

	it('is true if the fetched count somehow exceeds the cap (defensive)', () => {
		expect(isTrailFetchTruncated(201, 2, 100)).toBe(true)
	})

	it('is false for zero requested Assets — no query, nothing to truncate', () => {
		expect(isTrailFetchTruncated(0, 0, 100)).toBe(false)
	})

	it('scales the cap with the number of requested Assets', () => {
		expect(isTrailFetchTruncated(299, 3, 100)).toBe(false)
		expect(isTrailFetchTruncated(300, 3, 100)).toBe(true)
	})
})
