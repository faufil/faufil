import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { markQueriesRestored } from '../lib/query-persistence'
import { useRestoredCacheAge } from './useRestoredCacheAge'
import {
	createTestQueryClient,
	markAsRestored,
	observeQuery,
} from './useRestoredCacheAge.test-harness'

function Probe() {
	const restoredAt = useRestoredCacheAge()
	return createElement(Text, null, restoredAt ? restoredAt.toISOString() : 'null')
}

function renderProbe(queryClient: QueryClient) {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(
			createElement(QueryClientProvider, { client: queryClient }, createElement(Probe)),
		)
	})
	return renderer
}

function text(renderer: TestRenderer.ReactTestRenderer): string {
	const json = renderer.toJSON()
	const node = Array.isArray(json) ? json[0] : json
	return Array.isArray(node?.children) ? node.children.join('') : ''
}

describe('useRestoredCacheAge', () => {
	let queryClient: QueryClient
	let renderer: TestRenderer.ReactTestRenderer

	afterEach(() => {
		act(() => {
			renderer.unmount()
		})
		queryClient.clear()
	})

	it('is null with an empty cache', () => {
		queryClient = createTestQueryClient()
		renderer = renderProbe(queryClient)

		expect(text(renderer)).toBe('null')
	})

	it('is null for data fetched this session — no restore has ever happened', () => {
		// This is the case the original "just use dataUpdatedAt" shape got
		// wrong: seeded data with no `markQueriesRestored` snapshot at all must never be
		// reported, however old its `dataUpdatedAt` looks.
		queryClient = createTestQueryClient()
		renderer = renderProbe(queryClient)

		act(() => {
			queryClient.setQueryData([['poi', 'list'], { input: { operationId: 'op-1' } }], [])
		})

		expect(text(renderer)).toBe('null')
	})

	it('reflects the oldest dataUpdatedAt among whitelisted queries still exactly as restored', () => {
		const queryKey: QueryKey = [['poi', 'list'], { input: { operationId: 'op-1' } }]
		queryClient = createTestQueryClient()
		observeQuery(queryClient, queryKey)
		act(() => {
			queryClient.setQueryData(queryKey, [])
		})
		// Simulates the moment `persistQueryClient`'s restore completes — the query above
		// stands in for data rehydrated from AsyncStorage.
		markAsRestored(queryClient)
		renderer = renderProbe(queryClient)

		const isoString = text(renderer)
		expect(isoString).not.toBe('null')
		// Set moments ago by setQueryData — sanity bound rather than an exact match.
		expect(Date.now() - new Date(isoString).getTime()).toBeLessThan(5000)
	})

	it('disappears the moment a fetch succeeds since restore — no user gesture', () => {
		// AC2.
		const queryKey: QueryKey = [['poi', 'list'], { input: { operationId: 'op-1' } }]
		queryClient = createTestQueryClient()
		observeQuery(queryClient, queryKey)
		act(() => {
			queryClient.setQueryData(queryKey, [])
		})
		markAsRestored(queryClient)
		renderer = renderProbe(queryClient)
		expect(text(renderer)).not.toBe('null')

		act(() => {
			// A later successful fetch bumps `dataUpdateCount` past the snapshot taken at
			// restore, same as a real refetch landing would.
			queryClient.setQueryData(queryKey, [])
		})

		expect(text(renderer)).toBe('null')
	})

	it('is null for a restored query with no mounted screen watching it, the bug itself', () => {
		// Nothing ever subscribes an observer here — standing in for the screen that was
		// never visited this launch (staying on Messages, whose queries never include
		// `poi.list`) or an Operation switch that left this entry behind. Before the
		// fix this reported a growing age forever; it must now stay null.
		queryClient = createTestQueryClient()
		act(() => {
			queryClient.setQueryData([['poi', 'list'], { input: { operationId: 'op-1' } }], [])
		})
		markAsRestored(queryClient)
		renderer = renderProbe(queryClient)

		expect(text(renderer)).toBe('null')
	})

	it('starts reflecting a restored query the moment a screen mounts and observes it', () => {
		// The reverse of the case above: the query was restored unobserved (no banner
		// yet), then the user navigates to the screen that actually reads it.
		const queryKey: QueryKey = [['poi', 'list'], { input: { operationId: 'op-1' } }]
		queryClient = createTestQueryClient()
		act(() => {
			queryClient.setQueryData(queryKey, [])
		})
		markAsRestored(queryClient)
		renderer = renderProbe(queryClient)
		expect(text(renderer)).toBe('null')

		act(() => {
			observeQuery(queryClient, queryKey)
		})

		expect(text(renderer)).not.toBe('null')
	})

	it('goes back to null once its only observer unmounts, e.g. an Operation switch', () => {
		// The previous Operation's query is left with zero observers once the screen's
		// `useQuery` re-points at the new Operation's queryKey — it must stop counting
		// toward the banner even though its `dataUpdateCount` never moved.
		const queryKey: QueryKey = [['poi', 'list'], { input: { operationId: 'op-1' } }]
		queryClient = createTestQueryClient()
		const unsubscribe = observeQuery(queryClient, queryKey)
		act(() => {
			queryClient.setQueryData(queryKey, [])
		})
		markAsRestored(queryClient)
		renderer = renderProbe(queryClient)
		expect(text(renderer)).not.toBe('null')

		act(() => {
			unsubscribe()
		})

		expect(text(renderer)).toBe('null')
	})

	it('never reflects a query outside the persistence whitelist, even if restored', () => {
		queryClient = createTestQueryClient()
		act(() => {
			queryClient.setQueryData(
				[['position', 'listMyOrganizationCurrentAssets'], { input: { operationId: 'op-1' } }],
				[],
			)
		})
		markAsRestored(queryClient)
		renderer = renderProbe(queryClient)

		expect(text(renderer)).toBe('null')
	})

	it('never reflects a whitelisted query fetched fresh after restore, absent from the snapshot', () => {
		// A query that did not exist in the cache at restore time (e.g. the app was never
		// on this screen in the prior session) has no entry in `restoredUpdateCounts` at
		// all — fetching it live afterward must not retroactively count as "restored".
		queryClient = createTestQueryClient()
		markAsRestored(queryClient)
		renderer = renderProbe(queryClient)

		act(() => {
			queryClient.setQueryData([['zone', 'list'], { input: { operationId: 'op-1' } }], [])
		})

		expect(text(renderer)).toBe('null')
	})

	it('never reflects a query that live-fetched before restore landed', () => {
		// The race a review flagged: an ancestor-effect `useQuery` can fire and
		// resolve before `restoreFieldQueryCache`'s AsyncStorage read/parse finishes, so by
		// the time restore "completes" the query is already sitting in the live cache with
		// a `dataUpdateCount` from that live fetch, not from any persisted payload. Marking
		// restored from the payload itself (not `queryClient.getQueryCache().getAll()`)
		// must not snapshot it — the persisted payload here deliberately has no entry for
		// this query's hash at all.
		queryClient = createTestQueryClient()
		act(() => {
			queryClient.setQueryData([['poi', 'list'], { input: { operationId: 'op-1' } }], [])
		})
		markQueriesRestored(queryClient, [])
		renderer = renderProbe(queryClient)

		expect(text(renderer)).toBe('null')
	})

	it('updates reactively as the QueryCache changes', () => {
		const queryKey: QueryKey = [['zone', 'list'], { input: { operationId: 'op-1' } }]
		queryClient = createTestQueryClient()
		observeQuery(queryClient, queryKey)
		act(() => {
			queryClient.setQueryData(queryKey, [])
		})
		markAsRestored(queryClient)
		renderer = renderProbe(queryClient)
		expect(text(renderer)).not.toBe('null')

		act(() => {
			queryClient.clear()
		})
		expect(text(renderer)).toBe('null')
	})
})
