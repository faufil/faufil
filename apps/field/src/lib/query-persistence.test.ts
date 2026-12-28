import type { DehydratedState, QueryKey } from '@tanstack/react-query'
import { QueryClient, dehydrate } from '@tanstack/react-query'
import type { Persister } from '@tanstack/react-query-persist-client'

import {
	type PersistableQuerySnapshot,
	getRestoredQueryUpdateCounts,
	markQueriesRestored,
	oldestPersistedDataAge,
	restoreFieldQueryCache,
	shouldPersistQuery,
} from './query-persistence'

describe('shouldPersistQuery', () => {
	it.each([
		['operation.get', ['operation', 'get']],
		['poi.list', ['poi', 'list']],
		['poiType.list', ['poiType', 'list']],
		['zone.list', ['zone', 'list']],
		['zoneType.list', ['zoneType', 'list']],
		['assetStatus.list', ['assetStatus', 'list']],
		['assignment.myCurrent', ['assignment', 'myCurrent']],
		['assignment.listMyOrganizationRoster', ['assignment', 'listMyOrganizationRoster']],
	])('persists %s', (_label, path) => {
		expect(shouldPersistQuery([path, { input: { operationId: 'op-1' } }])).toBe(true)
	})

	it('never persists live position data — a Moyen frozen on a restored position is a lie', () => {
		expect(
			shouldPersistQuery([
				['position', 'listMyOrganizationCurrentAssets'],
				{ input: { operationId: 'op-1' } },
			]),
		).toBe(false)
	})

	it('never persists messages — separate read/unread model, out of scope', () => {
		expect(shouldPersistQuery([['message', 'list'], { input: {} }])).toBe(false)
		expect(shouldPersistQuery([['message', 'threads'], { input: {} }])).toBe(false)
	})

	it('never persists a whole-router prefix match — only the exact procedure path', () => {
		// `assignment.someFutureProcedure` must not silently ride along just because
		// `assignment.myCurrent` is allowed — see the module's own header comment.
		expect(shouldPersistQuery([['assignment', 'someFutureProcedure'], { input: {} }])).toBe(false)
	})

	it('handles an unprefixed/empty queryKey without throwing', () => {
		expect(shouldPersistQuery([])).toBe(false)
	})

	it('handles a queryKey whose first element is not an array', () => {
		// Defensive — not a shape `@trpc/tanstack-react-query` actually produces, but
		// this must degrade to "don't persist" rather than throw if it ever changes.
		expect(shouldPersistQuery(['not-an-array' as unknown as string[]])).toBe(false)
	})
})

// A snapshot whose `dataUpdateCount` matches `restoredUpdateCounts` for its hash — i.e.
// "still exactly as restored, no fetch has landed since" — and `hasObserver: true`, the
// common case in these tests (a mounted screen currently watching it); observer
// tests override it explicitly.
function restored(
	queryHash: string,
	overrides: Partial<PersistableQuerySnapshot> = {},
): PersistableQuerySnapshot {
	return {
		queryKey: [[queryHash]],
		queryHash,
		dataUpdatedAt: 1000,
		dataUpdateCount: 1,
		hasData: true,
		hasObserver: true,
		...overrides,
	}
}

describe('oldestPersistedDataAge (provenance, not age)', () => {
	it('returns null when there is no restore snapshot at all — nothing fetched this launch has been restored', () => {
		expect(oldestPersistedDataAge([], null)).toBeNull()
		expect(oldestPersistedDataAge([restored('poi.list')], null)).toBeNull()
	})

	it('returns null when nothing persisted-eligible has data', () => {
		const counts = new Map([['poi.list', 1]])
		expect(
			oldestPersistedDataAge(
				[
					{
						queryKey: [['poi', 'list']],
						queryHash: 'poi.list',
						dataUpdatedAt: 1000,
						dataUpdateCount: 1,
						hasData: false,
						hasObserver: true,
					},
				],
				counts,
			),
		).toBeNull()
	})

	it('ignores queries outside the whitelist even if restored and holding data', () => {
		const counts = new Map([['position.listMyOrganizationCurrentAssets', 1]])
		expect(
			oldestPersistedDataAge(
				[
					{
						queryKey: [['position', 'listMyOrganizationCurrentAssets']],
						queryHash: 'position.listMyOrganizationCurrentAssets',
						dataUpdatedAt: 1000,
						dataUpdateCount: 1,
						hasData: true,
						hasObserver: true,
					},
				],
				counts,
			),
		).toBeNull()
	})

	it('ignores a query whose dataUpdateCount moved past the restored snapshot — a fetch landed since', () => {
		// AC2 — the moment a successful fetch replaces restored data, this must stop
		// counting it, with no explicit "clear" step: the count itself diverges.
		const counts = new Map([['poi.list', 1]])
		expect(
			oldestPersistedDataAge([restored('poi.list', { dataUpdateCount: 2 })], counts),
		).toBeNull()
	})

	it('ignores a restored query with no live observer, nothing will ever refetch it', () => {
		// The bug: a screen never visited this launch (e.g. staying on Messages leaves
		// `poi.list` unobserved), or an Operation switch leaving the previous Operation's
		// entry with zero observers — either way `dataUpdateCount` can never move again, so
		// without this check the banner would report a growing age forever on a healthy
		// Liaison.
		const counts = new Map([['poi.list', 1]])
		expect(
			oldestPersistedDataAge([restored('poi.list', { hasObserver: false })], counts),
		).toBeNull()
	})

	it('reports a restored query the moment it gains an observer, all else equal', () => {
		const counts = new Map([['poi.list', 1]])
		expect(oldestPersistedDataAge([restored('poi.list', { hasObserver: true })], counts)).toBe(1000)
	})

	it('ignores a query absent from the restore snapshot even if it has data — never fetched at restore time', () => {
		// AC3 — data fetched live this session, with no persisted-cache restore ever
		// having touched it, must never be reported however "eligible" it otherwise looks.
		const counts = new Map([['zone.list', 1]])
		expect(oldestPersistedDataAge([restored('poi.list')], counts)).toBeNull()
	})

	it('returns the OLDEST dataUpdatedAt among still-restored eligible queries, not the newest', () => {
		const counts = new Map([
			['poi.list', 1],
			['zone.list', 1],
			['assetStatus.list', 1],
		])
		const age = oldestPersistedDataAge(
			[
				restored('poi.list', { queryKey: [['poi', 'list']], dataUpdatedAt: 5000 }),
				restored('zone.list', { queryKey: [['zone', 'list']], dataUpdatedAt: 1000 }),
				restored('assetStatus.list', { queryKey: [['assetStatus', 'list']], dataUpdatedAt: 9000 }),
			],
			counts,
		)

		expect(age).toBe(1000)
	})

	it('ignores an eligible-but-dataless query even if others still qualify', () => {
		const counts = new Map([
			['poi.list', 1],
			['zone.list', 1],
		])
		const age = oldestPersistedDataAge(
			[
				restored('poi.list', { queryKey: [['poi', 'list']], dataUpdatedAt: 5000 }),
				restored('zone.list', {
					queryKey: [['zone', 'list']],
					dataUpdatedAt: 1000,
					hasData: false,
				}),
			],
			counts,
		)

		expect(age).toBe(5000)
	})
})

// A minimal `DehydratedState['queries']` entry — only the fields `markQueriesRestored`
// actually reads (`queryHash`, `state.dataUpdateCount`).
function dehydratedQuery(queryHash: string, dataUpdateCount: number) {
	return {
		queryHash,
		queryKey: [[queryHash]],
		state: { dataUpdateCount },
	} as unknown as DehydratedState['queries'][number]
}

describe('markQueriesRestored / getRestoredQueryUpdateCounts', () => {
	it('is null for a QueryClient that was never marked', () => {
		const fakeClient = {} as unknown as QueryClient
		expect(getRestoredQueryUpdateCounts(fakeClient)).toBeNull()
	})

	it('snapshots from the persisted payload passed in, keyed by queryHash — not the live cache', () => {
		const fakeClient = {} as unknown as QueryClient

		markQueriesRestored(fakeClient, [
			dehydratedQuery('poi.list', 3),
			dehydratedQuery('zone.list', 1),
		])

		const snapshot = getRestoredQueryUpdateCounts(fakeClient)
		expect(snapshot).toEqual(
			new Map([
				['poi.list', 3],
				['zone.list', 1],
			]),
		)
	})

	it('scopes snapshots per QueryClient — a profile switch never leaks the previous one', () => {
		const clientA = {} as unknown as QueryClient
		const clientB = {} as unknown as QueryClient

		markQueriesRestored(clientA, [dehydratedQuery('poi.list', 1)])

		expect(getRestoredQueryUpdateCounts(clientA)).not.toBeNull()
		expect(getRestoredQueryUpdateCounts(clientB)).toBeNull()
	})

	it('never snapshots a query absent from the persisted payload, however live the cache is', () => {
		// The bug the review flagged: a same-launch live fetch can land in the QueryCache
		// before the AsyncStorage restore resolves. `markQueriesRestored` must only ever
		// reflect what the *payload* says was restored, not whatever else happens to be
		// sitting in the cache at call time — so passing a payload that omits a query's
		// hash must leave that hash out of the snapshot even if the caller knows the query
		// exists live.
		const fakeClient = {} as unknown as QueryClient

		markQueriesRestored(fakeClient, [dehydratedQuery('zone.list', 1)])

		const snapshot = getRestoredQueryUpdateCounts(fakeClient)
		expect(snapshot?.has('poi.list')).toBe(false)
	})
})

// A `Persister` fake whose `restoreClient()` can be made to resolve after the caller has
// had a chance to mutate the QueryClient — this is what lets the tests below simulate the
// restore race directly, instead of only unit-testing `markQueriesRestored` in
// isolation.
function fakePersister(restoreClient: Persister['restoreClient']): Persister {
	return {
		persistClient: jest.fn(),
		restoreClient,
		removeClient: jest.fn(),
	}
}

function makeQueryClient(): QueryClient {
	return new QueryClient({ defaultOptions: { queries: { gcTime: Number.POSITIVE_INFINITY } } })
}

describe('restoreFieldQueryCache', () => {
	const options = { maxAge: 1000 * 60, buster: 'v1' }

	it('hydrates the client and snapshots the persisted payload when a valid cache exists', async () => {
		const queryKey: QueryKey = [['poi', 'list'], { input: { operationId: 'op-1' } }]
		const source = makeQueryClient()
		source.setQueryData(queryKey, [])
		const clientState = dehydrate(source)
		const queryHash = clientState.queries[0]?.queryHash
		expect(queryHash).toBeDefined()

		const queryClient = makeQueryClient()
		const persister = fakePersister(async () => ({
			timestamp: Date.now(),
			buster: 'v1',
			clientState,
		}))

		await restoreFieldQueryCache(queryClient, persister, options)

		expect(queryClient.getQueryData(queryKey)).toEqual([])
		expect(getRestoredQueryUpdateCounts(queryClient)?.get(queryHash as string)).toBe(1)
	})

	it('never snapshots a query that live-fetched before the restore resolved, the exact race', async () => {
		// `restoreClient()` here only resolves after the test has already put a live
		// fetch's result into the QueryClient — standing in for a same-launch `useQuery`
		// winning the race against the AsyncStorage read. The persisted payload has no
		// entry for this query's hash at all (it was never part of what got persisted).
		const queryClient = makeQueryClient()
		const queryKey: QueryKey = [['poi', 'list'], { input: { operationId: 'op-1' } }]
		let liveQueryHash = ''
		const persister = fakePersister(async () => {
			queryClient.setQueryData(queryKey, ['live-fetched'])
			liveQueryHash = queryClient.getQueryCache().find({ queryKey })?.queryHash ?? ''
			return { timestamp: Date.now(), buster: 'v1', clientState: { queries: [], mutations: [] } }
		})

		await restoreFieldQueryCache(queryClient, persister, options)

		const snapshot = getRestoredQueryUpdateCounts(queryClient)
		expect(snapshot).not.toBeNull()
		expect(liveQueryHash).not.toBe('')
		expect(snapshot?.has(liveQueryHash)).toBe(false)
		// The live fetch itself must be untouched — restore must not clobber newer data.
		expect(queryClient.getQueryData(queryKey)).toEqual(['live-fetched'])
	})

	it('marks an empty snapshot (not null) when there is nothing persisted — a fresh install', async () => {
		const queryClient = makeQueryClient()
		const persister = fakePersister(async () => undefined)

		await restoreFieldQueryCache(queryClient, persister, options)

		expect(getRestoredQueryUpdateCounts(queryClient)).toEqual(new Map())
	})

	it('removes and discards an expired payload without hydrating', async () => {
		const queryClient = makeQueryClient()
		const removeClient = jest.fn()
		const persister: Persister = {
			persistClient: jest.fn(),
			removeClient,
			restoreClient: async () => ({
				timestamp: Date.now() - options.maxAge - 1,
				buster: 'v1',
				clientState: {
					queries: [
						{ queryHash: 'poi.list', queryKey: [['poi', 'list']], state: { dataUpdateCount: 1 } },
					],
					mutations: [],
				} as unknown as DehydratedState,
			}),
		}

		await restoreFieldQueryCache(queryClient, persister, options)

		expect(removeClient).toHaveBeenCalled()
		expect(getRestoredQueryUpdateCounts(queryClient)).toEqual(new Map())
		expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
	})

	it('removes and discards a payload with a different buster without hydrating', async () => {
		const queryClient = makeQueryClient()
		const removeClient = jest.fn()
		const persister: Persister = {
			persistClient: jest.fn(),
			removeClient,
			restoreClient: async () => ({
				timestamp: Date.now(),
				buster: 'v0-stale-schema',
				clientState: {
					queries: [
						{ queryHash: 'poi.list', queryKey: [['poi', 'list']], state: { dataUpdateCount: 1 } },
					],
					mutations: [],
				} as unknown as DehydratedState,
			}),
		}

		await restoreFieldQueryCache(queryClient, persister, options)

		expect(removeClient).toHaveBeenCalled()
		expect(getRestoredQueryUpdateCounts(queryClient)).toEqual(new Map())
	})

	it('discards the payload and still marks an empty snapshot when restoreClient throws', async () => {
		const queryClient = makeQueryClient()
		const removeClient = jest.fn()
		const persister: Persister = {
			persistClient: jest.fn(),
			removeClient,
			restoreClient: async () => {
				throw new Error('AsyncStorage read failed')
			},
		}

		await expect(restoreFieldQueryCache(queryClient, persister, options)).resolves.toBeUndefined()

		expect(removeClient).toHaveBeenCalled()
		expect(getRestoredQueryUpdateCounts(queryClient)).toEqual(new Map())
	})
})
