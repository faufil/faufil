// Pure helpers for the animated replay of the « Remontée dans le temps »
// view. Playback is purely client-side: a rAF loop in the parent
// advances the selected instant at a speed multiplier over the history loaded once
// for the replay session, with no server read per frame.

export interface PlaybackStep {
	// The next selected instant (epoch ms), clamped to the live edge.
	next: number
	// True once playback has caught up to the present — the caller stops playback
	// and re-arms live mode.
	reachedLive: boolean
}

// Advance the selected instant by `dtMs` of real wall-clock scaled by `speed`.
// Never runs past `now`: reaching (or crossing) the live edge clamps to `now`
// and reports `reachedLive`.
export function advancePlayback(
	selectedTime: number,
	dtMs: number,
	speed: number,
	now: number,
): PlaybackStep {
	const next = selectedTime + dtMs * speed
	if (next >= now) {
		return { next: now, reachedLive: true }
	}
	return { next, reachedLive: false }
}

// A replay session: the whole history loaded once, over [Operation
// start, `until`]; scrubbing, playing back and changing speed inside it cost no further
// request. `until` is frozen when the session opens, never re-anchored on the `nowMs`
// tick: leaking it in would reload the trace every second, a loop this design avoids.
// It opens as soon as the tab is shown, live included: the activity strip needs it.
export interface ReplaySession {
	id: number
	until: number
}

// Pure decision, called on every `isActive`/`isLive` transition (see the caller's
// effect, keyed on those two alone — not on `now`/`selectedTime`, which is what keeps
// an already-open session's identity, and therefore the trace query key, stable
// while playback or a live tick advances those values):
// - tab not shown ⇒ no session
// - arriving at live (tab opened, back to live) ⇒ a fresh session, `until` = `now`,
//   so the strip and the next departure cover everything up to that instant
// - leaving live ⇒ keep the open session, or open one if there is none
export function nextReplaySession(
	current: ReplaySession | null,
	params: { isActive: boolean; isLive: boolean; now: number; nextSessionId: number },
): ReplaySession | null {
	if (!params.isActive) return null
	if (params.isLive || !current) return { id: params.nextSessionId, until: params.now }
	return current
}
