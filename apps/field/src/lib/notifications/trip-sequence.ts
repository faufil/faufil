// The trip notification shows one Moyen's latest destination event. A destination
// supersedes the dispatch before it; an arrival or a withdrawal of a superseded dispatch that
// arrives late (a slow push, a dead zone) must not replace the newer destination.
//
// Module-level, like shown-notification-keys.ts: the push receiver and the in-app hooks share
// one JS context in the foreground. Bounded: a Tournée has a few dozen points at most.
const MAX_SUPERSEDED = 200

let current: string | null = null
let superseded: string[] = []

export type TripEvent = 'destination' | 'withdrawn' | 'arrival'

// Records the event and tells whether its notification may replace the trip notification.
export function tripEventShows(event: TripEvent, dispatchId: string): boolean {
	if (event !== 'destination') return !superseded.includes(dispatchId)
	if (current !== null && current !== dispatchId) {
		superseded = [...superseded, current].slice(-MAX_SUPERSEDED)
	}
	current = dispatchId
	return true
}

// Test-only: module state otherwise leaks between tests.
export function resetTripSequenceForTests(): void {
	current = null
	superseded = []
}
