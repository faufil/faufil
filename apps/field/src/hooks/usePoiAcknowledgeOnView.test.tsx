import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import type { MainTabParamList } from '../navigation'
import type { FieldOutboxApi } from './useFieldOutbox'
import { usePoiAcknowledgeOnView } from './usePoiAcknowledgeOnView'

// The mutation itself now lives behind the shared outbox
// (`outbox.submit`), not a `trpc.poiAssignment.acknowledge` mutation this hook owns
// directly — same fake-outbox shape every other outbox-consuming test file uses.
const mockOutboxSubmit = jest.fn(async (_entry: unknown) => ({ kind: 'sent' as const }))
// A stable reference, same as the real `useFieldOutbox`'s own memoized return —
// otherwise a fresh object every render would defeat the hook-under-test's own
// `[..., outbox]` effect dependency.
const stableOutbox: FieldOutboxApi = {
	entries: [],
	enqueue: jest.fn(async () => true),
	cancel: jest.fn(async () => true),
	dismiss: jest.fn(async () => {}),
	retry: jest.fn(async () => {}),
	drain: jest.fn(async () => {}),
	submit: mockOutboxSubmit,
	registerSending: jest.fn(async () => ({ accepted: true })),
	discardSending: jest.fn(async () => {}),
	retrySending: jest.fn(async () => {}),
}

interface Destination {
	id: string
	acknowledgedAt: string | null
}

let mockDestination: Destination | null = null
// Controls the foreground signal the hook reads; flipped per-test to simulate
// the app coming back to the foreground.
let mockAppActive = true

jest.mock('./useAppStateActive', () => ({
	useAppStateActive: () => mockAppActive,
}))

// Same hoisting/live-read constraint as usePoiArrivalNotification.test.tsx's own
// trpc mock — `queryFn` reads `mockDestination` live so a later `refetchQueries`
// observes fresh data, simulating a real 15s poll (or a subscription-triggered
// invalidation) resolving with a new destination.
jest.mock('../lib/trpc', () => {
	function fakeQuery<T>(key: string, data: () => T) {
		return (_input?: unknown, _opts?: unknown) => ({
			queryKey: [key],
			queryFn: () => Promise.resolve(data()),
			initialData: data(),
		})
	}
	return {
		useTRPC: () => ({
			poiAssignment: {
				myCurrent: {
					queryOptions: fakeQuery('poi-current', () => mockDestination),
					queryKey: () => ['poi-current'],
				},
			},
		}),
	}
})

function Probe({
	operationId,
	activeTab,
}: {
	operationId: string
	activeTab: keyof MainTabParamList
}) {
	usePoiAcknowledgeOnView({ operationId, activeTab, outbox: stableOutbox })
	return null
}

function makeClient() {
	return new QueryClient({
		defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } },
	})
}

async function renderProbe(activeTab: keyof MainTabParamList = 'Map', queryClient = makeClient()) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				QueryClientProvider,
				{ client: queryClient },
				createElement(Probe, { operationId: 'op-1', activeTab }),
			),
		)
	})
	await flush()
	return { renderer, queryClient }
}

async function rerender(
	renderer: TestRenderer.ReactTestRenderer,
	queryClient: QueryClient,
	activeTab: keyof MainTabParamList,
) {
	await act(async () => {
		renderer.update(
			createElement(
				QueryClientProvider,
				{ client: queryClient },
				createElement(Probe, { operationId: 'op-1', activeTab }),
			),
		)
	})
	await flush()
}

async function pollAgain(queryClient: QueryClient) {
	await act(async () => {
		await queryClient.refetchQueries({ queryKey: ['poi-current'] })
		// React Query's notifyManager batches the observer update via a
		// macrotask — a plain awaited microtask isn't enough here.
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
	await flush()
}

// `outbox.submit` runs its own microtask after being called; let it settle before
// asserting.
async function flush() {
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

beforeEach(() => {
	jest.clearAllMocks()
	mockDestination = null
	mockAppActive = true
})

describe('usePoiAcknowledgeOnView', () => {
	it('does not acknowledge when there is no active destination', async () => {
		await renderProbe('Map')

		expect(mockOutboxSubmit).not.toHaveBeenCalled()
	})

	it('acknowledges the active destination on view (foreground, destination tab)', async () => {
		mockDestination = { id: 'poi-1', acknowledgedAt: null }
		await renderProbe('Map')

		expect(mockOutboxSubmit).toHaveBeenCalledTimes(1)
		expect(mockOutboxSubmit.mock.calls[0][0]).toMatchObject({
			kind: 'poi-acknowledge',
			operationId: 'op-1',
			poiAssignmentId: 'poi-1',
		})
	})

	it('acknowledges from the Me tab too, not only the Map tab', async () => {
		mockDestination = { id: 'poi-1', acknowledgedAt: null }
		await renderProbe('Me')

		expect(mockOutboxSubmit).toHaveBeenCalledTimes(1)
	})

	it('does not acknowledge a destination that is already acknowledged', async () => {
		mockDestination = { id: 'poi-1', acknowledgedAt: '2026-01-01T00:00:00Z' }
		await renderProbe('Map')

		expect(mockOutboxSubmit).not.toHaveBeenCalled()
	})

	it('does not acknowledge while on a non-destination tab, then does once one becomes active', async () => {
		mockDestination = { id: 'poi-1', acknowledgedAt: null }
		const { renderer, queryClient } = await renderProbe('Messages')
		expect(mockOutboxSubmit).not.toHaveBeenCalled()

		await rerender(renderer, queryClient, 'Map')

		expect(mockOutboxSubmit).toHaveBeenCalledTimes(1)
	})

	it('does not acknowledge while backgrounded, then acknowledges on the next foreground', async () => {
		mockDestination = { id: 'poi-1', acknowledgedAt: null }
		mockAppActive = false
		const { renderer, queryClient } = await renderProbe('Map')
		expect(mockOutboxSubmit).not.toHaveBeenCalled()

		mockAppActive = true
		await rerender(renderer, queryClient, 'Map')

		expect(mockOutboxSubmit).toHaveBeenCalledTimes(1)
	})

	it('acknowledges a destination that only lands on a later poll (dispatched after mount)', async () => {
		const { queryClient } = await renderProbe('Map')
		expect(mockOutboxSubmit).not.toHaveBeenCalled()

		mockDestination = { id: 'poi-1', acknowledgedAt: null }
		await pollAgain(queryClient)

		expect(mockOutboxSubmit).toHaveBeenCalledTimes(1)
	})

	it('acknowledges only once across repeated polls of the same destination', async () => {
		mockDestination = { id: 'poi-1', acknowledgedAt: null }
		const { queryClient } = await renderProbe('Map')

		await pollAgain(queryClient)
		await pollAgain(queryClient)

		expect(mockOutboxSubmit).toHaveBeenCalledTimes(1)
	})

	it('acknowledges again for a new destination after a previous one was acknowledged', async () => {
		mockDestination = { id: 'poi-1', acknowledgedAt: null }
		const { queryClient } = await renderProbe('Map')
		expect(mockOutboxSubmit).toHaveBeenCalledTimes(1)

		mockDestination = { id: 'poi-2', acknowledgedAt: null }
		await pollAgain(queryClient)

		expect(mockOutboxSubmit).toHaveBeenCalledTimes(2)
		expect(mockOutboxSubmit.mock.calls[1][0]).toMatchObject({ poiAssignmentId: 'poi-2' })
	})
})
