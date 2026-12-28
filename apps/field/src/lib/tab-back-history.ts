// Android back inside an operation's `Main` tab navigator.
//
// `Main` is alone in the root stack, so React Navigation has nothing to go back
// to: `useOperationDeparture` listens to `BackHandler` itself and asks this
// module what to do, so the *decision* is pure and unit-tested independently of
// the navigation wiring.
//
// The history is an ordered list of visited tabs, most-recent last, each tab
// present at most once — so "the previously-visited tab" is always the entry
// just below the current top. Generic over the tab-name union so callers keep
// their exact route typing (no casts at the call site).

export type BackDecision<T extends string = string> = { type: 'tab'; tab: T } | { type: 'leave' }

// Record a tab becoming active. Re-entering an already-visited tab moves it back
// to the top rather than duplicating it, so the chain below it stays meaningful.
export function pushVisitedTab<T extends string>(history: readonly T[], tab: T): T[] {
	return [...history.filter((entry) => entry !== tab), tab]
}

// Consume a "back to the previous tab": drop the current (top) entry so the tab
// we just returned to becomes the new top.
export function popVisitedTab<T extends string>(history: readonly T[]): T[] {
	return history.slice(0, -1)
}

// Decide what a back gesture should do given the current visit history:
// - ≥2 distinct tabs visited → step back to the one just below the current top.
// - otherwise we're on the first-visited tab (or history is empty) → offer to
//   leave the operation (the confirmation), never out of the app.
export function resolveBackDecision<T extends string>(history: readonly T[]): BackDecision<T> {
	if (history.length >= 2) return { type: 'tab', tab: history[history.length - 2] }
	return { type: 'leave' }
}
