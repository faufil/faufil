// The field app's QueryClient, which until now was `new QueryClient()`
// with no configuration at all, i.e. every v5 default: `retry: 3`, `networkMode:
// 'online'`, and — because React Native has no `navigator.onLine` — a client convinced
// it is permanently connected.
//
// Two deliberate settings, plus the cache hooks that let every query outcome feed the
// Liaison verdict.
import { isSessionRevokedError } from '@faufil/domain'
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

import { recordRequestFailed, recordRequestSucceeded } from './liaison-store'
import { PERSISTED_QUERY_PATHS, QUERY_CACHE_MAX_AGE_MS } from './query-persistence'
import { recordSessionRevoked } from './session-revocation-store'

// /4 — a SESSION_REVOKED tRPC error can land from any query or
// mutation (`protectedProcedure` throws it uniformly), so it is trapped here, at the
// QueryClient level, rather than at each call site — the one place every request in the
// app already passes through. RootNavigator (App.tsx) subscribes to the store this
// records into and runs the wipe.
function handleQueryOrMutationError(error: unknown): void {
	if (isSessionRevokedError(error)) recordSessionRevoked()
}

// 2 instead of the default 3, to put a query's verdict on the same footing as the
// Liaison's ("un seul seuil mental au lieu de deux"). With exponential
// backoff and a 15s timeout, three attempts took over 45s to surface an error —
// long enough that a crew member concluded the app was broken before it said so.
export const QUERY_RETRY_COUNT = 2

export function createFieldQueryClient(): QueryClient {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: QUERY_RETRY_COUNT } },
		// Every query outcome is evidence about whether exchange works. The position
		// pipeline is the richer source in an Operation (it beats every GPS cadence,
		// and work from outside React), but on screens that
		// mostly read, this is what keeps the verdict current.
		//
		// Note this fires on the *settled* query, after its retries: a single flaky
		// request does not count as a failure here, which sits well with the "two
		// consecutive failures" rule rather than double-counting against it.
		queryCache: new QueryCache({
			onSuccess: () => recordRequestSucceeded(),
			onError: (error) => {
				recordRequestFailed()
				handleQueryOrMutationError(error)
			},
		}),
		// Mutations get no Liaison wiring (react-query has no `onSuccess` cache
		// hook for them the way `queryCache` does, and the position pipeline already
		// covers that signal — see `queryCache`'s own comment); this cache exists solely
		// to catch a SESSION_REVOKED a mutation surfaces, which a query-only hook would
		// miss entirely.
		mutationCache: new MutationCache({
			onError: (error) => handleQueryOrMutationError(error),
		}),
	})

	// Review — `query-persistence.ts`'s 7-day `maxAge` is fiction without this.
	// react-query's in-memory `gcTime` (5 min default) evicts a query the moment it
	// has had zero observers for that long, regardless of `maxAge`: the eight
	// whitelisted queries would silently drop out of the *next* persisted snapshot
	// well before a week passed, e.g. a crew member who checked the roster once early
	// on then stayed on the Map tab. Scoped to exactly the persisted paths (not a
	// global default) so unrelated queries — position data above all — still get
	// garbage-collected promptly rather than lingering in memory for a week.
	for (const path of PERSISTED_QUERY_PATHS) {
		queryClient.setQueryDefaults([path.split('.')], { gcTime: QUERY_CACHE_MAX_AGE_MS })
	}

	return queryClient
}
