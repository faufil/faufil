// `noAsset`, split from useCurrentAssignment.test.tsx (size ratchet), same scaffold.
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
	initialDataUpdatedAt?: number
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
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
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
	return queryClient
}

async function flush() {
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

beforeEach(() => {
	jest.clearAllMocks()
	mockLoadActiveAssignment.mockResolvedValue(null)
	mockQueryOptions = fakeUnsettledQuery('assignment-current')
})

// « SOS » and « Partir en solo » are hidden on a « no Moyen » answer only.
describe('useCurrentAssignment noAsset', () => {
	it('is true once the server answered « no Moyen »', async () => {
		mockQueryOptions = fakeSettledQuery('assignment-current', null)
		await renderProbe('op-1')

		expect(hookResult?.noAsset).toBe(true)
	})

	it('is false before the first answer, even with nothing kept on the phone', async () => {
		await renderProbe('op-1')

		expect(hookResult?.noAsset).toBe(false)
	})

	it('is false when the « no Moyen » was restored from the cache at launch', async () => {
		mockQueryOptions = () => ({
			queryKey: ['assignment-current'],
			queryFn: () => new Promise(() => {}),
			initialData: null,
			initialDataUpdatedAt: 1,
		})
		await renderProbe('op-1')

		expect(hookResult?.noAsset).toBe(false)
	})

	it('is false after a failed read, even over an earlier « no Moyen »', async () => {
		let fail = false
		mockQueryOptions = () => ({
			queryKey: ['assignment-current'],
			queryFn: () => (fail ? Promise.reject(new Error('offline')) : Promise.resolve(null)),
		})
		const queryClient = await renderProbe('op-1')
		await flush()
		expect(hookResult?.noAsset).toBe(true)

		fail = true
		await act(async () => {
			await queryClient.refetchQueries({ queryKey: ['assignment-current'] })
		})
		await flush()

		expect(hookResult?.noAsset).toBe(false)
	})

	it('does not blink while the answer is read again, even with a Moyen kept on the phone', async () => {
		mockLoadActiveAssignment.mockResolvedValue({ operationId: 'op-1', assetId: 'asset-9' })
		let answer: () => Promise<unknown> = () => Promise.resolve(null)
		mockQueryOptions = () => ({ queryKey: ['assignment-current'], queryFn: () => answer() })
		const queryClient = await renderProbe('op-1')
		await flush()
		expect(hookResult?.noAsset).toBe(true)

		answer = () => new Promise(() => {})
		await act(async () => {
			void queryClient.invalidateQueries({ queryKey: ['assignment-current'] })
		})
		await flush()

		expect(hookResult?.noAsset).toBe(true)
	})

	it('turns false when a Moyen is assigned', async () => {
		let answer: unknown = null
		mockQueryOptions = () => ({
			queryKey: ['assignment-current'],
			queryFn: () => Promise.resolve(answer),
		})
		const queryClient = await renderProbe('op-1')
		await flush()
		expect(hookResult?.noAsset).toBe(true)

		answer = { assetId: 'asset-1' }
		await act(async () => {
			await queryClient.invalidateQueries({ queryKey: ['assignment-current'] })
		})
		await flush()

		expect(hookResult?.noAsset).toBe(false)
	})
})
