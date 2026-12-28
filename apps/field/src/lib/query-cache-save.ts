// What the phone writes of the react-query cache. A refresh that fails keeps the
// data on screen but turns the query to `error`, and `defaultShouldDehydrateQuery` only keeps
// `success`: every failed poll used to drop a query from the saved cache, so an app reopened
// during a server outage came back empty (no Operation, so no SOS button). Here any
// whitelisted query holding data is saved, and saved as succeeded at its data's own date
// (`dataUpdatedAt`), so `RestoredCacheNotice` gives the right age.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import type { DehydrateOptions, DehydratedState } from '@tanstack/react-query'
import type { PersistedClient } from '@tanstack/react-query-persist-client'

import { QUERY_CACHE_STORAGE_KEY, shouldPersistQuery } from './query-persistence'

export const fieldDehydrateOptions: DehydrateOptions = {
	shouldDehydrateQuery: (query) =>
		query.state.data !== undefined && shouldPersistQuery(query.queryKey),
}

type DehydratedQuery = DehydratedState['queries'][number]

function asSucceeded(query: DehydratedQuery): DehydratedQuery {
	if (query.state.status !== 'error') return query
	return {
		...query,
		state: {
			...query.state,
			status: 'success',
			error: null,
			fetchFailureCount: 0,
			fetchFailureReason: null,
		},
	}
}

export function withSucceededQueries(client: PersistedClient): PersistedClient {
	return {
		...client,
		clientState: { ...client.clientState, queries: client.clientState.queries.map(asSucceeded) },
	}
}

export function createFieldQueryPersister() {
	return createAsyncStoragePersister({
		storage: AsyncStorage,
		key: QUERY_CACHE_STORAGE_KEY,
		serialize: (client) => JSON.stringify(withSucceededQueries(client)),
	})
}
