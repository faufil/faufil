import { type QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

// The app is in the foreground: `AppState.currentState` is not 'active' under Jest.
jest.mock('./useAppStateActive', () => ({ useAppStateActive: () => true }))

import {
	RESTORED_REFRESH_INTERVAL_MS,
	useRefreshRestoredQueries,
} from './useRefreshRestoredQueries'
import { useRestoredCacheAge } from './useRestoredCacheAge'
import { createTestQueryClient, markAsRestored } from './useRestoredCacheAge.test-harness'

const STATUSES_KEY = [['assetStatus', 'list'], { input: { operationId: 'op-1' }, type: 'query' }]

// What MainTabs mounts: a screen watching `assetStatus.list`, which has no
// `refetchInterval`. `staleTime: Infinity` so subscribing alone fetches nothing, the way a
// restored query whose mount-time fetch already failed sits.
function watchStatuses(queryClient: QueryClient, queryFn: () => Promise<unknown>) {
	const observer = new QueryObserver(queryClient, {
		queryKey: STATUSES_KEY,
		queryFn,
		staleTime: Number.POSITIVE_INFINITY,
		retry: false,
	})
	return observer.subscribe(() => {})
}

let restoredAt: Date | null = null
function Probe() {
	restoredAt = useRestoredCacheAge()
	useRefreshRestoredQueries()
	return null
}

async function flush() {
	await act(async () => {
		await Promise.resolve()
		await Promise.resolve()
	})
}

describe('useRefreshRestoredQueries', () => {
	let queryClient: QueryClient
	let renderer: TestRenderer.ReactTestRenderer
	let unwatch: () => void

	beforeEach(() => {
		jest.useFakeTimers()
		queryClient = createTestQueryClient()
	})

	afterEach(() => {
		act(() => {
			renderer.unmount()
		})
		unwatch()
		queryClient.clear()
		jest.useRealTimers()
	})

	function render() {
		act(() => {
			renderer = TestRenderer.create(
				createElement(QueryClientProvider, { client: queryClient }, createElement(Probe)),
			)
		})
	}

	it('rereads the restored data at once, without waiting for the Liaison', async () => {
		const queryFn = jest.fn().mockResolvedValue([{ id: 'st-available' }])
		queryClient.setQueryData(STATUSES_KEY, [{ id: 'st-old' }])
		markAsRestored(queryClient)
		unwatch = watchStatuses(queryClient, queryFn)
		render()
		expect(restoredAt).not.toBeNull()
		await flush()

		expect(queryFn).toHaveBeenCalledTimes(1)
		expect(restoredAt).toBeNull()
	})

	it('tries again on its beat while the reread keeps failing, and stops once it worked', async () => {
		const queryFn = jest
			.fn()
			.mockRejectedValueOnce(new Error('timeout'))
			.mockResolvedValue([{ id: 'st-available' }])
		queryClient.setQueryData(STATUSES_KEY, [{ id: 'st-old' }])
		markAsRestored(queryClient)
		unwatch = watchStatuses(queryClient, queryFn)
		render()
		await flush()
		expect(queryFn).toHaveBeenCalledTimes(1)
		expect(restoredAt).not.toBeNull()

		await act(async () => {
			jest.advanceTimersByTime(RESTORED_REFRESH_INTERVAL_MS)
		})
		await flush()
		expect(queryFn).toHaveBeenCalledTimes(2)
		expect(restoredAt).toBeNull()

		await act(async () => {
			jest.advanceTimersByTime(RESTORED_REFRESH_INTERVAL_MS * 3)
		})
		expect(queryFn).toHaveBeenCalledTimes(2)
	})

	it('fetches nothing when no restored data is shown', async () => {
		const queryFn = jest.fn().mockResolvedValue([])
		queryClient.setQueryData(STATUSES_KEY, [{ id: 'st-live' }])
		unwatch = watchStatuses(queryClient, queryFn)
		render()
		await act(async () => {
			jest.advanceTimersByTime(RESTORED_REFRESH_INTERVAL_MS * 3)
		})
		expect(queryFn).not.toHaveBeenCalled()
	})
})
