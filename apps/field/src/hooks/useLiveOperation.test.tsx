import {
	QueryClient,
	QueryClientProvider,
	focusManager,
	notifyManager,
} from '@tanstack/react-query'
import TestRenderer, { act } from 'react-test-renderer'

// What the server answers to `operation.get`; `null` makes the read fail (no network).
let mockOperation: { sosEnabled: boolean; status: string } | null = null
let mockActiveAlerts: Array<{ id: string; cause: string; state: string }> = []
const mockOperationGet = jest.fn(async () => {
	if (mockOperation === null) throw new Error('offline')
	return mockOperation
})
jest.mock('../lib/trpc', () => {
	const trpc = {
		operation: {
			get: {
				queryOptions: (input: unknown, options: Record<string, unknown> = {}) => ({
					...options,
					queryKey: ['operation.get', input],
					queryFn: () => mockOperationGet(),
				}),
			},
		},
		field: {
			missionContext: {
				queryOptions: (input: unknown) => ({
					queryKey: ['field.missionContext', input],
					queryFn: async () => ({ activeAlerts: mockActiveAlerts }),
				}),
			},
		},
		alert: { lift: { mutationOptions: (options: Record<string, unknown>) => options } },
	}
	return { useTRPC: () => trpc }
})

jest.mock('./useFieldRealtimeEvent', () => ({ useFieldRealtimeEvent: () => undefined }))
// `useSos` reads who is signed in, to tell their own lifted SOS.
jest.mock('./useFieldSession', () => ({
	useFieldSession: () => ({ session: { user: { id: 'user-me' } } }),
}))

import type { FieldOutboxApi } from './useFieldOutbox'
import { OPERATION_POLL_MS, useLiveOperation } from './useLiveOperation'
import { type SosApi, useSos } from './useSos'

const OP = '11111111-1111-4111-8111-111111111111'

const outbox = {
	entries: [],
	enqueue: jest.fn(),
	cancel: jest.fn(),
	dismiss: jest.fn(async () => undefined),
	drain: jest.fn(),
	submit: jest.fn(async () => ({ kind: 'sent' }) as const),
	registerSending: jest.fn(),
	discardSending: jest.fn(),
	retrySending: jest.fn(),
} as unknown as FieldOutboxApi

let sos: SosApi
let renderer: TestRenderer.ReactTestRenderer | null = null
let client: QueryClient | null = null

// MainTabs' shape: the poll and the SOS read the same Operation, the SOS hook alone does
// not poll it.
async function mount() {
	client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
	const queryClient = client
	function Probe() {
		useLiveOperation(OP)
		sos = useSos({ operationId: OP, outbox, resumeTrackingNow: jest.fn() })
		return null
	}
	await act(async () => {
		renderer = TestRenderer.create(
			<QueryClientProvider client={queryClient}>
				<Probe />
			</QueryClientProvider>,
		)
	})
	await act(async () => {
		await jest.advanceTimersByTimeAsync(0)
	})
}

async function waitOnePoll() {
	await act(async () => {
		await jest.advanceTimersByTimeAsync(OPERATION_POLL_MS)
	})
}

beforeEach(() => {
	jest.useFakeTimers()
	// react-query hands new data to React through a `setTimeout(0)` it captured before the
	// fake clock was installed, so the clock would never run it: notify at once instead.
	notifyManager.setScheduler((callback) => callback())
})

afterEach(async () => {
	await act(async () => {
		renderer?.unmount()
	})
	client?.clear()
	renderer = null
	client = null
	mockOperation = null
	mockActiveAlerts = []
	mockOperationGet.mockClear()
	focusManager.setFocused(undefined)
	notifyManager.setScheduler((callback) => setTimeout(callback, 0))
	jest.useRealTimers()
})

describe('useLiveOperation', () => {
	it('shows the SOS button within one poll once the Coordination turns it on', async () => {
		mockOperation = { sosEnabled: false, status: 'ACTIVE' }
		await mount()
		expect(sos.enabled).toBe(false)

		mockOperation = { sosEnabled: true, status: 'ACTIVE' }
		await waitOnePoll()
		expect(sos.enabled).toBe(true)
	})

	it('shows it within one poll once the Operation goes « Ouverte »', async () => {
		mockOperation = { sosEnabled: true, status: 'PLANNED' }
		await mount()
		expect(sos.enabled).toBe(false)

		mockOperation = { sosEnabled: true, status: 'ACTIVE' }
		await waitOnePoll()
		expect(sos.enabled).toBe(true)
	})

	it('hides the SOS button within one poll once the Coordination turns it off', async () => {
		mockOperation = { sosEnabled: true, status: 'ACTIVE' }
		await mount()
		expect(sos.enabled).toBe(true)

		mockOperation = { sosEnabled: false, status: 'ACTIVE' }
		await waitOnePoll()
		expect(sos.enabled).toBe(false)
	})

	it('keeps a SOS already sent on the map, liftable, after the button is turned off', async () => {
		mockOperation = { sosEnabled: true, status: 'ACTIVE' }
		mockActiveAlerts = [{ id: 'a1', cause: 'sos', state: 'open' }]
		await mount()

		mockOperation = { sosEnabled: false, status: 'ACTIVE' }
		await waitOnePoll()
		expect(sos.view).toEqual({ kind: 'sent', alertId: 'a1' })
		expect(sos.enabled).toBe(true)
	})

	it('keeps the last known setting when the read fails for want of network', async () => {
		mockOperation = { sosEnabled: true, status: 'ACTIVE' }
		await mount()

		mockOperation = null
		await waitOnePoll()
		expect(mockOperationGet).toHaveBeenCalledTimes(2)
		expect(sos.enabled).toBe(true)
	})

	it('does not read the Operation again while the app is in the background', async () => {
		mockOperation = { sosEnabled: true, status: 'ACTIVE' }
		await mount()
		expect(mockOperationGet).toHaveBeenCalledTimes(1)

		act(() => focusManager.setFocused(false))
		await waitOnePoll()
		await waitOnePoll()
		expect(mockOperationGet).toHaveBeenCalledTimes(1)
	})
})
