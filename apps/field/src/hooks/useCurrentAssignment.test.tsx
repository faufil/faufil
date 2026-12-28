import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { useCurrentAssignment } from './useCurrentAssignment'

const mockLoadActiveAssignment = jest.fn()
const mockPersistActiveAssignment = jest.fn().mockResolvedValue(undefined)
// `resolveAssignmentHeld` stays real (pure, already unit-tested in
// active-assignment.test.ts) — only the AsyncStorage-backed reads/writes are stubbed.
jest.mock('../lib/active-assignment', () => ({
	...jest.requireActual('../lib/active-assignment'),
	loadActiveAssignment: (...args: unknown[]) => mockLoadActiveAssignment(...args),
	persistActiveAssignment: (...args: unknown[]) => mockPersistActiveAssignment(...args),
}))

const mockStopPositionTracking = jest.fn().mockResolvedValue(undefined)
jest.mock('../lib/stop-tracking', () => ({
	stopPositionTracking: (...args: unknown[]) => mockStopPositionTracking(...args),
}))

// Same fakeQuery(key, data) convention as usePoiArrivalNotification.test.tsx, plus an
// "unsettled" variant whose queryFn never resolves — the only way to hold
// `assignment.myCurrent` in its pre-settled state (isSuccess false) long enough to
// exercise the persisted fallback below.
function fakeSettledQuery(key: string, data: unknown) {
	return () => ({ queryKey: [key], queryFn: () => Promise.resolve(data), initialData: data })
}
function fakeUnsettledQuery(key: string) {
	return () => ({ queryKey: [key], queryFn: () => new Promise(() => {}) })
}

let mockQueryOptions: () => {
	queryKey: unknown[]
	queryFn: () => Promise<unknown>
	initialData?: unknown
} = fakeUnsettledQuery('assignment-current')

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		assignment: {
			myCurrent: {
				queryOptions: (..._args: unknown[]) => mockQueryOptions(),
			},
		},
	}),
}))

// Never mounted inside a FieldRealtimeProvider — same "no-op outside a provider"
// precedent every other screen/hook test using useFieldRealtimeEvent already relies on
// (see that hook's own doc comment); the realtime-invalidation wiring itself is covered
// by useFieldRealtimeEvent.test.tsx.

let hookResult: ReturnType<typeof useCurrentAssignment> | undefined

function Probe({ operationId }: { operationId: string }) {
	hookResult = useCurrentAssignment(operationId)
	return null
}

async function renderProbe(operationId: string) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } },
	})
	await act(async () => {
		TestRenderer.create(
			createElement(
				QueryClientProvider,
				{ client: queryClient },
				createElement(Probe, { operationId }),
			),
		)
	})
	// react-query batches its post-fetch state update through `notifyManager`, which uses
	// a real `setTimeout(0)` (a macrotask), not a microtask — a plain `await
	// Promise.resolve()` never reaches it. A real timer tick flushes both that and the
	// plain `loadActiveAssignment().then(setPersistedAssignment)` effect.
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

beforeEach(() => {
	jest.clearAllMocks()
	mockLoadActiveAssignment.mockResolvedValue(null)
	mockQueryOptions = fakeUnsettledQuery('assignment-current')
})

describe('useCurrentAssignment (extracted from MainTabs.tsx)', () => {
	it('holds the Moyen once the live query settles with an Assignment, and persists it locally', async () => {
		mockQueryOptions = fakeSettledQuery('assignment-current', { assetId: 'asset-1' })
		await renderProbe('op-1')

		expect(hookResult?.assignmentHeld).toBe(true)
		expect(hookResult?.assignment).toEqual({ assetId: 'asset-1' })
		expect(mockPersistActiveAssignment).toHaveBeenCalledWith({
			operationId: 'op-1',
			assetId: 'asset-1',
		})
	})

	it('reports not held, and stops tracking, once the live query settles with no Assignment', async () => {
		mockQueryOptions = fakeSettledQuery('assignment-current', null)
		await renderProbe('op-1')

		expect(hookResult?.assignmentHeld).toBe(false)
		expect(mockStopPositionTracking).toHaveBeenCalledWith('assignment-lost')
	})

	it('falls back to a locally persisted Assignment for this Operation while the live query is unsettled', async () => {
		mockLoadActiveAssignment.mockResolvedValue({ operationId: 'op-1', assetId: 'asset-9' })
		await renderProbe('op-1')

		expect(hookResult?.assignmentHeld).toBe(true)
		expect(mockStopPositionTracking).not.toHaveBeenCalled()
	})

	it('ignores a persisted Assignment from a different Operation', async () => {
		mockLoadActiveAssignment.mockResolvedValue({ operationId: 'op-other', assetId: 'asset-9' })
		await renderProbe('op-1')

		expect(hookResult?.assignmentHeld).toBe(false)
	})
})
