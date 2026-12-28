import { useQueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

import { getRestoredQueryUpdateCounts, oldestPersistedDataAge } from '../lib/query-persistence'
import { snapshotQueries } from '../lib/restored-queries'

// The React adapter over `oldestPersistedDataAge`
// (query-persistence.ts), read from the live QueryCache. Mounted directly by each view
// that reads persisted reference data (AssetScreen, MapScreen, MessagesScreen) via
// RestoredCacheNotice — deliberately NOT folded into LiaisonBanner the way it
// originally shipped: "this view is still showing what the persisted cache restored"
// and "the Liaison is down" are different facts that often coincide but are not the
// same one — a cold restart deep offline shows both at once,
// but the Liaison can recover well before any of these specific queries gets refetched,
// and a view can restore old data while perfectly online (the whitelisted `useQuery`
// calls simply haven't refired yet). Gating this on Liaison visibility, as before,
// would hide it in exactly that second case.
//
// `useSyncExternalStore` over `QueryCache.subscribe`, the same idiom `useLiaison.ts`
// already uses for the Liaison store — a passive event listener, not a timer, so it
// carries none of the periodic-background-cost risk of Sentry FIELD-2.
export function useRestoredCacheAge(): Date | null {
	const queryClient = useQueryClient()
	const queryCache = queryClient.getQueryCache()
	const oldestUpdatedAt = useSyncExternalStore(
		(onStoreChange) => queryCache.subscribe(onStoreChange),
		() =>
			oldestPersistedDataAge(
				snapshotQueries(queryClient),
				getRestoredQueryUpdateCounts(queryClient),
			),
	)
	return oldestUpdatedAt === null ? null : new Date(oldestUpdatedAt)
}
