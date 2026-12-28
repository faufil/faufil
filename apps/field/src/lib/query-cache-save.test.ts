import { QueryClient, dehydrate } from '@tanstack/react-query'
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client'

import { fieldDehydrateOptions, withSucceededQueries } from './query-cache-save'
import { restoreFieldQueryCache } from './query-persistence'

const operationKey = [['operation', 'get'], { input: { id: 'op-1' }, type: 'query' }]
const operation = { id: 'op-1', name: 'Recherche Vercors', sosEnabled: true, status: 'ACTIVE' }

function makeQueryClient() {
	return new QueryClient({
		defaultOptions: { queries: { retry: false, gcTime: Number.POSITIVE_INFINITY } },
	})
}

// Saves `source` as the app does (dehydrate, then the persister's serialize), and reads it
// back into a fresh client the way a cold start does.
async function saveAndReopen(source: QueryClient): Promise<QueryClient> {
	const saved: PersistedClient = withSucceededQueries({
		timestamp: Date.now(),
		buster: 'v1',
		clientState: dehydrate(source, fieldDehydrateOptions),
	})
	const stored = JSON.parse(JSON.stringify(saved)) as PersistedClient
	const persister: Persister = {
		persistClient: async () => undefined,
		restoreClient: async () => stored,
		removeClient: async () => undefined,
	}
	const reopened = makeQueryClient()
	await restoreFieldQueryCache(reopened, persister, { maxAge: 60_000, buster: 'v1' })
	return reopened
}

describe('saving the field query cache', () => {
	let clients: QueryClient[] = []
	afterEach(() => {
		for (const client of clients) client.clear()
		clients = []
	})

	it('keeps the Operation when its last refresh failed, saved as succeeded at its own date', async () => {
		const source = makeQueryClient()
		clients.push(source)
		await source.fetchQuery({ queryKey: operationKey, queryFn: async () => operation })
		const fetchedAt = source.getQueryState(operationKey)?.dataUpdatedAt
		await source
			.fetchQuery({
				queryKey: operationKey,
				queryFn: async () => {
					throw new Error('Network request failed')
				},
				staleTime: 0,
			})
			.catch(() => undefined)
		expect(source.getQueryState(operationKey)?.status).toBe('error')

		const reopened = await saveAndReopen(source)
		clients.push(reopened)

		expect(reopened.getQueryData(operationKey)).toEqual(operation)
		const state = reopened.getQueryState(operationKey)
		expect(state?.status).toBe('success')
		expect(state?.error).toBeNull()
		expect(state?.dataUpdatedAt).toBe(fetchedAt)
	})

	it('saves no query without data, and none outside the list', async () => {
		const source = makeQueryClient()
		clients.push(source)
		await source
			.fetchQuery({
				queryKey: operationKey,
				queryFn: async () => {
					throw new Error('Network request failed')
				},
			})
			.catch(() => undefined)
		source.setQueryData([['position', 'listMyOrganizationCurrentAssets'], {}], [])

		const saved = dehydrate(source, fieldDehydrateOptions)

		expect(saved.queries).toEqual([])
	})
})
