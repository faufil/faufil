import type { AppStateStatus } from 'react-native'

// /Sentry FIELD-2 — the pure decision behind `useAppStateTelemetry`, split out so it
// can be unit-tested directly against plain values instead of a real `AppState` native
// module (same reasoning `liaison.ts` is split from `useLiaison.ts`).
export interface AppStateTransitionResult {
	// Carried forward into the next call's `backgroundEnteredAt` argument — `null` once
	// back in `active`, otherwise the original entry timestamp (not bumped by an
	// intermediate non-active state, e.g. iOS's `inactive`).
	backgroundEnteredAt: number | null
	// Only non-null on the transition that lands back on `active` from a tracked
	// `backgroundEnteredAt` — every other transition (including the very first move away
	// from `active`) reports `null`, matching `recordAppStateTransition`'s own contract.
	backgroundDurationMs: number | null
}

export function computeAppStateTransition(
	backgroundEnteredAt: number | null,
	nextState: AppStateStatus,
	nowMs: number,
): AppStateTransitionResult {
	if (nextState !== 'active') {
		// Only the *first* step away from active starts the clock — a further
		// transition between two non-active states (`background` → `inactive`, iOS's
		// own intermediate state) must not reset it.
		return { backgroundEnteredAt: backgroundEnteredAt ?? nowMs, backgroundDurationMs: null }
	}
	return {
		backgroundEnteredAt: null,
		backgroundDurationMs: backgroundEnteredAt === null ? null : nowMs - backgroundEnteredAt,
	}
}
