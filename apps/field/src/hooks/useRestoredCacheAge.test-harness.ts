import type { QueryKey } from '@tanstack/react-query'
import { QueryClient, QueryObserver, dehydrate } from '@tanstack/react-query'

import { markQueriesRestored } from '../lib/query-persistence'

// Shared by useRestoredCacheAge.test.tsx and RestoredCacheNotice.test.tsx, both of
// which need to simulate "a mounted screen is actually watching this query" (the condition
// `oldestPersistedDataAge` now requires) and "the persisted cache restored this query"
// without a real persist/restore round trip or a full app tree.

// `oldestPersistedDataAge` now also requires a live observer (`Query.getObserversCount() >
// 0`), matching a screen actually mounting a `useQuery` for that key. `setQueryData` alone
// never creates one (see `createTestQueryClient` below), so any test that wants to be
// "still watched by a mounted screen" has to subscribe one explicitly — a bare
// `QueryObserver` rather than a real component, since these tests only care about the
// observer *existing*, not about what it renders. `enabled: false` keeps it from ever
// actually fetching.
export function observeQuery(queryClient: QueryClient, queryKey: QueryKey): () => void {
	const observer = new QueryObserver(queryClient, { queryKey, enabled: false })
	return observer.subscribe(() => {})
}

// Simulates `restoreFieldQueryCache` snapshotting the *persisted payload* rather than the
// live cache — since these tests seed queries straight via
// `setQueryData` (no real persist/restore round trip), dehydrating the live client's
// current state stands in for "this is what the persisted payload contained".
export function markAsRestored(queryClient: QueryClient): void {
	markQueriesRestored(queryClient, dehydrate(queryClient).queries)
}

// `gcTime: Infinity` — a query seeded via `setQueryData` has zero observers (nothing calls
// `useQuery` for it) unless a test calls `observeQuery` above, so with the library's default
// 5-minute `gcTime` it schedules a real `setTimeout` for its own removal. That timer would
// otherwise still be pending after the test (and this file's Jest environment) tears down,
// and firing later throws ("trying to `import` a file after the Jest environment has been
// torn down") instead of a clean pass. No real component ever seeds a query this way — this
// is purely to keep the test process's exit clean.
export function createTestQueryClient(): QueryClient {
	return new QueryClient({ defaultOptions: { queries: { gcTime: Number.POSITIVE_INFINITY } } })
}
