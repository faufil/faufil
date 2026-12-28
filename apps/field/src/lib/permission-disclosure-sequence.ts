import type { DisclosureKind } from './disclosure-acknowledgement'

export interface DisclosureSequenceState {
	// The moment both disclosures are tied to (see MainTabs.tsx): the instant a crew
	// member is reachable by the PC, which is when a permission's value first becomes
	// demonstrable. Nothing is shown before this, position included — the pre-existing
	// quirk this ticket also fixes (the position disclosure used to block MainTabs
	// regardless of Assignment).
	assignmentHeld: boolean
	locationAcknowledged: boolean
	notificationsAcknowledged: boolean
	// Whether the OS already grants the notification permission independently of our own
	// disclosure — e.g. a device where it was granted before this disclosure existed.
	// Showing our own explanation ahead of a system prompt that will never fire again
	// would be pure friction with nothing left to prepare for, so a granted permission
	// short-circuits its disclosure exactly like an acknowledged one does. Location has
	// no equivalent input: `usePositionTracking` only learns the system state *after*
	// its own disclosure is acknowledged (the OS prompt is what that acknowledgment
	// unlocks), so there is no "already granted" fact available ahead of it to check.
	notificationsGranted: boolean
}

// The single source of truth for "which disclosure, if any, belongs on screen
// right now". A pure function of persisted/system state — no React, no AsyncStorage, no
// navigation — MainTabs just renders whatever this returns. The two `if`s below are
// exclusive by construction (each returns before the next is reached), which is what
// keeps this from ever answering with more than one disclosure at once — the regression
// this ticket exists to prevent (see Testing Decisions).
export function resolveNextDisclosure(state: DisclosureSequenceState): DisclosureKind | null {
	if (!state.assignmentHeld) return null
	if (!state.locationAcknowledged) return 'location'
	if (!state.notificationsAcknowledged && !state.notificationsGranted) return 'notifications'
	return null
}
