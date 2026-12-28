// /4 — same module-store shape as `liaison-store.ts`: a
// `SESSION_REVOKED` tRPC error can land from any query or mutation, wired from
// `query-client.ts`'s `QueryCache`/`MutationCache` `onError` hooks — outside the React
// tree that would otherwise need to be the one reading it. App.tsx's RootNavigator
// subscribes to run the wipe and swap to the login screen with an explanatory message.
let revoked = false
const listeners = new Set<() => void>()

export function isSessionRevoked(): boolean {
	return revoked
}

export function subscribeToSessionRevocation(listener: () => void): () => void {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

// Idempotent on purpose: several queries/mutations can fail with `SESSION_REVOKED` in
// the same tick (e.g. a batch of in-flight requests all presenting the same now-dead
// token), and only the first should notify — a second `recordSessionRevoked()` while
// already tripped is not a new event.
export function recordSessionRevoked(): void {
	if (revoked) return
	revoked = true
	for (const listener of listeners) listener()
}

// Called once the wipe this trip caused has actually run and the app is back on the
// login screen — otherwise a later, unrelated session (a fresh login on the same
// process) would still read `isSessionRevoked() === true` from the previous one.
export function resetSessionRevocation(): void {
	revoked = false
}

// Test-only reset — same precedent as `__resetLiaisonForTests`.
export function __resetSessionRevocationForTests(): void {
	revoked = false
	listeners.clear()
}
