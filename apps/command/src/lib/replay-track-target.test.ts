import { describe, expect, it } from 'vitest'

import { LIVE_FOLLOW_LAG_MS, replayTrackTarget } from './replay-track-target'

// At live, the history follows the live edge (the activity strip counts Moyens
// moving after the tab was opened); replaying, it reaches the replayed instant only.
describe('replayTrackTarget', () => {
	const base = {
		isActive: true,
		isLive: false,
		frameTime: 40_000,
		selectedTime: 50_000,
		now: 90_000,
	}

	it('follows the live edge, less the allowed lag, while live', () => {
		expect(replayTrackTarget({ ...base, isLive: true })).toBe(90_000 - LIVE_FOLLOW_LAG_MS)
	})

	it('reaches the replayed instant only, the lower of frame and state, while replaying', () => {
		expect(replayTrackTarget(base)).toBe(40_000)
		expect(replayTrackTarget({ ...base, frameTime: 60_000 })).toBe(50_000)
	})

	it('loads nothing while the tab is not shown', () => {
		expect(replayTrackTarget({ ...base, isActive: false, isLive: true })).toBe(
			Number.NEGATIVE_INFINITY,
		)
	})
})
