// One notification per event and per phone. An arrival, an Alerte or a
// Message can reach the same phone through two or three doors: the app's own detection or
// poll, the realtime event, and the push. All of them key the event the same way (the push
// carries the key as `collapseKey`), and the first one to record it is the one that rings.
//
// Module-level: the push receiver and the in-app hooks share one JS context in the
// foreground, so they share this set. The notification id is the same key too, so a
// duplicate that slips through (another JS context) replaces rather than stacks.
import { createLogEntryDedup } from './push-payload'

let shownKeys = createLogEntryDedup()

// Records the key and tells whether it had been seen.
export function notificationKeySeenBefore(key: string): boolean {
	return shownKeys.seenBefore(key)
}

// Test-only: module state otherwise leaks between tests that reuse the same ids.
export function resetShownNotificationKeysForTests(): void {
	shownKeys = createLogEntryDedup()
}
