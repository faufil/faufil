import type { QueryClient } from '@tanstack/react-query'

import {
	type PersistableQuerySnapshot,
	getRestoredQueryUpdateCounts,
	stillRestoredQueries,
} from './query-persistence'

// The live QueryCache read as `PersistableQuerySnapshot`s, for `oldestPersistedDataAge`
// (useRestoredCacheAge.ts) and `refetchStillRestored` below.
export function snapshotQueries(queryClient: QueryClient): PersistableQuerySnapshot[] {
	return queryClient
		.getQueryCache()
		.getAll()
		.map((query) => ({
			queryKey: query.queryKey,
			queryHash: query.queryHash,
			dataUpdatedAt: query.state.dataUpdatedAt,
			dataUpdateCount: query.state.dataUpdateCount,
			hasData: query.state.data !== undefined,
			// Only a query some mounted `useQuery` is actually watching can ever
			// refetch and leave the restored set; see `oldestPersistedDataAge`.
			hasObserver: query.getObserversCount() > 0,
		}))
}

// « Données du cache : il y a… » stayed up for minutes after the server answered
// again. react-query refetches on reconnect only when netinfo itself went offline and back:
// with signal but no server, the mount-time fetch failed after its retries, and a query
// with no `refetchInterval` (the type catalogs, `assetStatus.list`) never ran again. This
// refetches what the notice dates, joining a fetch already in flight rather than
// cancelling it.
export function refetchStillRestored(queryClient: QueryClient): Promise<void> {
	const hashes = new Set(
		stillRestoredQueries(
			snapshotQueries(queryClient),
			getRestoredQueryUpdateCounts(queryClient),
		).map((query) => query.queryHash),
	)
	if (hashes.size === 0) return Promise.resolve()
	return queryClient.refetchQueries(
		{ predicate: (query) => hashes.has(query.queryHash) },
		{ cancelRefetch: false, throwOnError: false },
	)
}
