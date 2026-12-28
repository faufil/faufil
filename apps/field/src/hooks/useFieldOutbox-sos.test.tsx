import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import TestRenderer, { act } from 'react-test-renderer'

// Same in-memory AsyncStorage fake as outbox-drain-once.test.ts / poi-outbox-store.test.ts —
// real `poi-outbox-store.ts` behind it, so a bug in the persistence wiring itself would
// still show up here rather than being mocked away. Imported first so its own
// `jest.mock('@react-native-async-storage/async-storage', ...)` registers before
// anything below transitively requires the real module.
import { clearMockAsyncStorage } from '../lib/async-storage-fake.test-helpers'

// The one real network seam: everything above and below it (poi-outbox.ts,
// poi-outbox-drain.ts, poi-outbox-store.ts) is exercised for real.
const mockSendOutboxEntry = jest.fn()
jest.mock('../lib/outbox-send', () => ({
	sendOutboxEntry: (...args: unknown[]) => mockSendOutboxEntry(...args),
}))

// A controllable connectivity source — no NetInfo import at all (would throw under
// Jest, see connectivity.ts's own comment). `mockOnline` defaults to true throughout:
// the retry-backoff tests deliberately reproduce the real case of a transport that
// never drops while the server itself stays unreachable, so no transition ever fires.
let mockOnline = true
type ConnectivityListener = (state: { online: boolean }) => void
let mockConnectivityListeners: Array<ConnectivityListener> = []
jest.mock('../lib/connectivity', () => ({
	readConnectivity: () => Promise.resolve({ online: mockOnline }),
	onConnectivityChange: (listener: ConnectivityListener) => {
		mockConnectivityListeners.push(listener)
		return () => {
			mockConnectivityListeners = mockConnectivityListeners.filter(
				(candidate) => candidate !== listener,
			)
		}
	},
}))

// Stable references across renders and calls — a fresh object literal every call (the
// naive shape for a jest.mock factory) makes `useTRPC()`'s identity change on every
// render, which cascades into `drain`/`submit` being recreated every render too and,
// combined with fake timers in the retry-backoff tests below, spins React's effect
// re-subscription into a render loop that never settles. Declared inside the factory
// itself (jest.mock forbids referencing most out-of-scope variables).
jest.mock('../lib/trpc', () => {
	const trpc = {
		poi: { list: { queryKey: (input: unknown) => ['poi.list', input] } },
		assignment: { myCurrent: { queryKey: (input: unknown) => ['assignment.myCurrent', input] } },
		poiAssignment: {
			myCurrent: { queryKey: (input: unknown) => ['poiAssignment.myCurrent', input] },
		},
		message: { list: { queryKey: (input: unknown) => ['message.list', input] } },
		field: { missionContext: { queryKey: (input: unknown) => ['field.missionContext', input] } },
	}
	const trpcClient = {}
	return {
		useTRPC: () => trpc,
		useTRPCClient: () => trpcClient,
	}
})
// The attachment lane uploads to the active server; stable for the same reason.
jest.mock('../lib/server-profile', () => {
	const value = { profile: { apiUrl: 'https://api.test', requestOrigin: 'https://app.test' } }
	return { useServerProfile: () => value }
})

import {
	__resetLiaisonForTests,
	getLiaisonState,
	recordRequestFailed,
	recordRequestSucceeded,
} from '../lib/liaison-store'
import { requestOutboxDrain } from '../lib/outbox-retry-bus'
import type { AssetSetStatusEntry, OutboxEntry } from '../lib/poi-outbox'
import { resetPoiOutboxState } from '../lib/poi-outbox-store'
import { type FieldOutboxApi, useFieldOutbox } from './useFieldOutbox'

let hookResult: FieldOutboxApi
// The hook subscribes to the real `outbox-retry-bus` and to the mocked connectivity
// module for as long as it's mounted (exactly like MainTabs in production). Leaving a
// previous test's Probe mounted would leave its listeners live too, so a later test's
// `requestOutboxDrain()` (or a connectivity transition) could still reach a stale hook
// instance racing the current one against the same shared `poi-outbox-store` module.
let currentRenderer: TestRenderer.ReactTestRenderer | null = null

function Probe() {
	hookResult = useFieldOutbox()
	return null
}

async function renderProbe(queryClient: QueryClient) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			<QueryClientProvider client={queryClient}>
				<Probe />
			</QueryClientProvider>,
		)
	})
	currentRenderer = renderer
	return renderer
}

afterEach(async () => {
	if (currentRenderer) {
		await act(async () => {
			currentRenderer?.unmount()
		})
		currentRenderer = null
	}
})

function statusEntry(overrides: Partial<AssetSetStatusEntry> = {}): AssetSetStatusEntry {
	return {
		id: 'status-1',
		kind: 'asset-set-status',
		operationId: 'op-1',
		statusId: 'status-available',
		createdAt: 1,
		status: 'pending',
		attempts: 0,
		...overrides,
	}
}

// Under fake timers: lets the chain a resolved send touches off settle, well short of the
// 5 s base retry, so a pass never comes from the retry timer.
async function flushMicrotasks() {
	await act(async () => {
		await jest.advanceTimersByTimeAsync(100)
	})
}

beforeEach(() => {
	resetPoiOutboxState()
	clearMockAsyncStorage()
	jest.clearAllMocks()
	mockOnline = true
	mockConnectivityListeners = []
	mockSendOutboxEntry.mockReset()
	mockSendOutboxEntry.mockResolvedValue(undefined)
})

function sosEntry(createdAt: number): OutboxEntry {
	return {
		id: 'sos',
		kind: 'sos-raise',
		operationId: 'op-1',
		createdAt,
		status: 'pending',
		attempts: 0,
	}
}

function messageEntry(createdAt: number): OutboxEntry {
	return {
		id: 'message',
		kind: 'message-send',
		operationId: 'op-1',
		targetType: 'asset',
		targetAssetId: 'asset-1',
		text: 'On arrive',
		createdAt,
		status: 'pending',
		attempts: 0,
	}
}

const sentIds = () => mockSendOutboxEntry.mock.calls.map(([, entry]) => (entry as OutboxEntry).id)

// The ticket's own scenario: the phone has network but the server is down for five
// minutes, while a POI-like write, a message and then an SOS are queued.
async function queueBehindADeadServer() {
	mockSendOutboxEntry.mockRejectedValue({ data: { httpStatus: 503 } })
	await renderProbe(new QueryClient())
	await act(async () => {
		await hookResult.enqueue(statusEntry({ id: 'status', createdAt: 1 }))
		await hookResult.enqueue(messageEntry(2))
		await hookResult.enqueue(sosEntry(3))
	})
	await act(async () => {
		await jest.advanceTimersByTimeAsync(5 * 60_000)
	})
	mockSendOutboxEntry.mockClear()
	mockSendOutboxEntry.mockResolvedValue(undefined)
}

describe('useFieldOutbox — an SOS waiting goes first', () => {
	beforeEach(() => {
		jest.useFakeTimers()
		__resetLiaisonForTests()
	})
	afterEach(() => {
		jest.useRealTimers()
	})

	it('while an SOS waits, retries never wait more than 10 seconds', async () => {
		await queueBehindADeadServer()
		mockSendOutboxEntry.mockRejectedValue({ data: { httpStatus: 503 } })

		await act(async () => {
			await jest.advanceTimersByTimeAsync(10_000)
		})
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(1)
		expect(sentIds()).toEqual(['sos'])
	})

	it('when the server answers again, the SOS arrives first, within 10 seconds', async () => {
		await queueBehindADeadServer()

		await act(async () => {
			await jest.advanceTimersByTimeAsync(10_000)
		})
		expect(sentIds()).toEqual(['sos', 'status', 'message'])
		expect(hookResult.entries).toEqual([])
	})

	it('a Liaison back to good restarts the queue at once, without waiting for the timer', async () => {
		await queueBehindADeadServer()
		recordRequestFailed()
		recordRequestFailed()
		expect(getLiaisonState().status).toBe('lost')

		await act(async () => {
			recordRequestSucceeded()
			await Promise.resolve()
		})
		await flushMicrotasks()

		expect(sentIds()).toEqual(['sos', 'status', 'message'])
	})

	it('with the phone network cut then back, the SOS also goes first', async () => {
		mockOnline = false
		await renderProbe(new QueryClient())
		mockSendOutboxEntry.mockRejectedValue(new TypeError('Network request failed'))
		await act(async () => {
			await hookResult.enqueue(statusEntry({ id: 'status', createdAt: 1 }))
			await hookResult.enqueue(messageEntry(2))
			await hookResult.enqueue(sosEntry(3))
		})
		mockSendOutboxEntry.mockClear()
		mockSendOutboxEntry.mockResolvedValue(undefined)

		mockOnline = true
		await act(async () => {
			for (const listener of mockConnectivityListeners) listener({ online: true })
			await Promise.resolve()
		})
		await flushMicrotasks()

		expect(sentIds()).toEqual(['sos', 'status', 'message'])
	})

	it('a Pause queued before the SOS does not put the Moyen back in Pause after it', async () => {
		mockSendOutboxEntry.mockRejectedValue({ data: { httpStatus: 503 } })
		await renderProbe(new QueryClient())
		await act(async () => {
			await hookResult.enqueue(statusEntry({ id: 'pause', statusId: 'unavailable', pause: true }))
			await hookResult.enqueue(sosEntry(3))
		})
		mockSendOutboxEntry.mockClear()
		mockSendOutboxEntry.mockResolvedValue(undefined)

		await act(async () => {
			requestOutboxDrain()
			await Promise.resolve()
		})
		await flushMicrotasks()

		expect(sentIds()).toEqual(['sos'])
		expect(hookResult.entries).toEqual([])
	})
})
