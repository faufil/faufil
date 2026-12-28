import { describe, expect, it } from 'vitest'

import { advancePlayback, nextReplaySession } from './time-travel-playback'

describe('advancePlayback', () => {
	const now = 100_000

	it('advances the selected instant by dt × speed', () => {
		expect(advancePlayback(0, 250, 1, now)).toEqual({ next: 250, reachedLive: false })
		expect(advancePlayback(0, 250, 4, now)).toEqual({ next: 1000, reachedLive: false })
		expect(advancePlayback(1000, 100, 16, now)).toEqual({ next: 2600, reachedLive: false })
	})

	it('clamps to the live edge and reports reachedLive when it catches up', () => {
		expect(advancePlayback(99_900, 200, 1, now)).toEqual({ next: now, reachedLive: true })
		// Overshoot from a large step is still clamped exactly to `now`.
		// 99_000 + 1000ms × 16 = 115_000, past the 100_000 edge.
		expect(advancePlayback(99_000, 1000, 16, now)).toEqual({ next: now, reachedLive: true })
	})

	it('treats landing exactly on the live edge as reachedLive', () => {
		expect(advancePlayback(99_000, 1000, 1, now)).toEqual({ next: now, reachedLive: true })
	})
})

// A replay session must stay untouched by `now`/`selectedTime` advancing
// while replaying, which is what keeps the trace query key stable across an entire
// animated replay.
describe('nextReplaySession', () => {
	const at = (now: number, nextSessionId: number, isLive = false, isActive = true) => ({
		isActive,
		isLive,
		now,
		nextSessionId,
	})

	it('opens a session when the tab is shown, live included', () => {
		expect(nextReplaySession(null, at(10_000, 1, true))).toEqual({ id: 1, until: 10_000 })
	})

	it('has no session while the tab is not shown', () => {
		const opened = nextReplaySession(null, at(10_000, 1, true))
		expect(nextReplaySession(opened, at(20_000, 2, false, false))).toBeNull()
	})

	it('keeps the open session when leaving live, however far now has moved', () => {
		const opened = nextReplaySession(null, at(10_000, 1, true))
		const replaying = nextReplaySession(opened, at(70_000, 2))
		expect(replaying).toBe(opened) // same reference — no new object, no new query key
		expect(nextReplaySession(replaying, at(90_000, 3))).toBe(opened)
	})

	it('opens a session when leaving live without one', () => {
		expect(nextReplaySession(null, at(10_000, 1))).toEqual({ id: 1, until: 10_000 })
	})

	it('opens a fresh session with a fresh frozen bound on returning to live', () => {
		const first = nextReplaySession(null, at(10_000, 1, true))
		expect(nextReplaySession(first, at(30_000, 2, true))).toEqual({ id: 2, until: 30_000 })
	})
})
