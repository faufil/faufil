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

import { requestOutboxDrain } from '../lib/outbox-retry-bus'
import type { AssetSetStatusEntry } from '../lib/poi-outbox'
import { resetPoiOutboxState, writePoiOutbox } from '../lib/poi-outbox-store'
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

function createDeferred<T = void>() {
	let resolve!: (value: T) => void
	let reject!: (reason?: unknown) => void
	const promise = new Promise<T>((res, rej) => {
		resolve = res
		reject = rej
	})
	return { promise, resolve, reject }
}

// A real macrotask boundary drains every microtask queued ahead of it in one go — the
// chain a resolved send touches off (invalidate, persist, re-render, `nextToSend`, the
// next send) is several hops deep, more than a fixed number of bare `Promise.resolve()`
// rounds reliably clears.
async function flushMicrotasks(times = 2) {
	for (let i = 0; i < times; i++) {
		// eslint-disable-next-line no-await-in-loop
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0))
		})
	}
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

describe('useFieldOutbox — ordering', () => {
	it('submit does not let a fresh write overtake an older entry still queued or in flight', async () => {
		const deferredA = createDeferred<void>()
		mockSendOutboxEntry.mockImplementation((_client: unknown, entry: { id: string }) =>
			entry.id === 'a' ? deferredA.promise : Promise.resolve(undefined),
		)
		await writePoiOutbox([statusEntry({ id: 'a', createdAt: 1 })])

		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		// The mount's own drain has already reached "sending A" and is now paused on our
		// deferred — this is the state a responder submitting a second write while an
		// earlier one is stuck behind a dead zone actually sees.
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(1)

		// A distinct `statusId` from A's — same `statusId` would collide on
		// `naturalKeyOf`'s dedup key and collapse B into a no-op rather than a second
		// queued entry, which isn't the scenario this test is after.
		let outcome: Awaited<ReturnType<FieldOutboxApi['submit']>> | undefined
		await act(async () => {
			outcome = await hookResult.submit(
				statusEntry({ id: 'b', createdAt: 2, statusId: 'status-unavailable' }),
			)
		})

		// The buggy version attempted a direct send here regardless of A still being in
		// flight — asserting the call count stayed at 1 is what catches that regression.
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(1)
		expect(outcome).toEqual({ kind: 'queued', accepted: true })

		await act(async () => {
			deferredA.resolve()
		})
		await flushMicrotasks()

		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(2)
		expect(mockSendOutboxEntry.mock.calls[0][1].id).toBe('a')
		expect(mockSendOutboxEntry.mock.calls[1][1].id).toBe('b')
		expect(hookResult.entries).toEqual([])
	})

	it('still takes the direct fast path when nothing is queued or in flight', async () => {
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		let outcome: Awaited<ReturnType<FieldOutboxApi['submit']>> | undefined
		await act(async () => {
			outcome = await hookResult.submit(statusEntry({ id: 'solo' }))
		})

		expect(outcome).toEqual({ kind: 'sent' })
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(1)
		expect(hookResult.entries).toEqual([])
	})

	// The fast path used to never touch the queue at all, so a second `submit()`
	// made while the first was still awaiting its response also read the queue as empty
	// and also took the fast path, racing it unordered. Reproduces the exact scenario a
	// review found: two writes made moments apart, both while the transport still
	// looks online, the first's response simply slower than the second's would have been.
	it('does not let a second fast-path submit race one still awaiting its own response', async () => {
		const deferredA = createDeferred<void>()
		mockSendOutboxEntry.mockImplementation((_client: unknown, entry: { id: string }) =>
			entry.id === 'a' ? deferredA.promise : Promise.resolve(undefined),
		)
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		let submitAPromise!: ReturnType<FieldOutboxApi['submit']>
		await act(async () => {
			submitAPromise = hookResult.submit(statusEntry({ id: 'a', createdAt: 1 }))
			// A real macrotask boundary to drain the chain this fast-path call touches off
			// (`registerSending`'s enqueue/mark/persist) up to the point it blocks on our
			// deferred `sendOutboxEntry` call — same technique as `flushMicrotasks` below.
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		// A registered itself as `sending` before its request went out — this is what a
		// concurrent call below must be able to see.
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(1)
		expect(hookResult.entries).toEqual([expect.objectContaining({ id: 'a', status: 'sending' })])

		let outcomeB: Awaited<ReturnType<FieldOutboxApi['submit']>> | undefined
		await act(async () => {
			outcomeB = await hookResult.submit(
				statusEntry({ id: 'b', createdAt: 2, statusId: 'status-unavailable' }),
			)
		})

		// The buggy version attempted a direct send here regardless of A still being in
		// flight — asserting the call count stayed at 1 is what catches that regression.
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(1)
		expect(outcomeB).toEqual({ kind: 'queued', accepted: true })

		let outcomeA: Awaited<ReturnType<FieldOutboxApi['submit']>> | undefined
		await act(async () => {
			deferredA.resolve()
			outcomeA = await submitAPromise
		})
		await flushMicrotasks()

		expect(outcomeA).toEqual({ kind: 'sent' })
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(2)
		expect(mockSendOutboxEntry.mock.calls[0][1].id).toBe('a')
		expect(mockSendOutboxEntry.mock.calls[1][1].id).toBe('b')
		expect(hookResult.entries).toEqual([])
	})

	it('does not block the fast path behind a merely failed entry, which never sends again on its own', async () => {
		await writePoiOutbox([
			statusEntry({
				id: 'dead',
				createdAt: 1,
				status: 'failed',
				failureReason: 'field.outbox.failureNotFound',
			}),
		])
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		let outcome: Awaited<ReturnType<FieldOutboxApi['submit']>> | undefined
		await act(async () => {
			outcome = await hookResult.submit(statusEntry({ id: 'fresh', createdAt: 2 }))
		})

		expect(outcome).toEqual({ kind: 'sent' })
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(1)
		expect(mockSendOutboxEntry.mock.calls[0][1].id).toBe('fresh')
	})
})

describe('useFieldOutbox — retry independent of NetInfo', () => {
	afterEach(() => {
		jest.useRealTimers()
	})

	it('retries a retryable failure on its own backoff timer, with no connectivity transition at all', async () => {
		jest.useFakeTimers()
		mockSendOutboxEntry.mockRejectedValue({ data: { httpStatus: 500 } })
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		await act(async () => {
			await hookResult.enqueue(statusEntry({ id: 'retry-me' }))
		})
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(1)
		expect(hookResult.entries[0]?.status).toBe('pending')
		// No entry in `mockConnectivityListeners` is ever invoked below — the loop must
		// wake up purely from its own timer.
		expect(mockConnectivityListeners.length).toBeGreaterThan(0)

		await act(async () => {
			await jest.advanceTimersByTimeAsync(5_000)
		})
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(2)

		// Backoff has doubled: 5s was not enough to trigger the third attempt.
		await act(async () => {
			await jest.advanceTimersByTimeAsync(5_000)
		})
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(2)

		await act(async () => {
			await jest.advanceTimersByTimeAsync(5_000)
		})
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(3)
	})

	it('resets the backoff to its base delay once a send actually gets through', async () => {
		jest.useFakeTimers()
		mockSendOutboxEntry.mockRejectedValue({ data: { httpStatus: 500 } })
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		await act(async () => {
			await hookResult.enqueue(statusEntry({ id: 'flaky' }))
		})
		await act(async () => {
			await jest.advanceTimersByTimeAsync(5_000)
		})
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(2)

		// It gets through on this attempt — the entry leaves the queue.
		mockSendOutboxEntry.mockResolvedValue(undefined)
		await act(async () => {
			await hookResult.drain()
		})
		expect(hookResult.entries).toEqual([])

		// A brand new failure should wait the *base* delay again, not the doubled one the
		// previous stretch of unreachability had climbed to.
		mockSendOutboxEntry.mockRejectedValue({ data: { httpStatus: 500 } })
		await act(async () => {
			await hookResult.enqueue(statusEntry({ id: 'flaky-again' }))
		})
		const callsBeforeAdvance = mockSendOutboxEntry.mock.calls.length
		await act(async () => {
			await jest.advanceTimersByTimeAsync(5_000)
		})
		expect(mockSendOutboxEntry.mock.calls.length).toBe(callsBeforeAdvance + 1)
	})

	it('a manual retry request (the Liaison banner tap) drains immediately, without waiting out the backoff', async () => {
		jest.useFakeTimers()
		mockSendOutboxEntry.mockRejectedValue({ data: { httpStatus: 500 } })
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		await act(async () => {
			await hookResult.enqueue(statusEntry({ id: 'nudge-me' }))
		})
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(1)

		mockSendOutboxEntry.mockResolvedValue(undefined)
		await act(async () => {
			requestOutboxDrain()
			await Promise.resolve()
		})

		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(2)
		expect(hookResult.entries).toEqual([])
	})
})

describe('useFieldOutbox — 4xx gives up, 5xx/network retries', () => {
	it('a permanent refusal (4xx) leaves the entry failed and never resends it', async () => {
		mockSendOutboxEntry.mockRejectedValue({ data: { code: 'NOT_FOUND', httpStatus: 404 } })
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		await act(async () => {
			await hookResult.enqueue(statusEntry({ id: 'refused' }))
		})

		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(1)
		expect(hookResult.entries[0]?.status).toBe('failed')
		expect(hookResult.entries[0]?.failureReason).toBe('field.poiOutbox.failureNotFound')

		// Draining again (as a later connectivity transition or a manual tap would) must
		// not resend a `failed` entry — `nextToSend` only ever offers `pending` ones.
		await act(async () => {
			await hookResult.drain()
		})
		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(1)
	})

	it('a transient failure (5xx) keeps the entry pending rather than marking it failed', async () => {
		mockSendOutboxEntry.mockRejectedValue({ data: { httpStatus: 500 } })
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		await act(async () => {
			await hookResult.enqueue(statusEntry({ id: 'transient' }))
		})

		expect(hookResult.entries).toHaveLength(1)
		expect(hookResult.entries[0]?.status).toBe('pending')
	})

	it('submit gives up outright on a 4xx refusal rather than queuing it', async () => {
		mockSendOutboxEntry.mockRejectedValue({ data: { code: 'FORBIDDEN', httpStatus: 403 } })
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		let outcome: Awaited<ReturnType<FieldOutboxApi['submit']>> | undefined
		await act(async () => {
			outcome = await hookResult.submit(statusEntry({ id: 'forbidden' }))
		})

		expect(outcome).toEqual({ kind: 'gave-up', messageKey: 'field.poiOutbox.failureForbidden' })
		expect(hookResult.entries).toEqual([])
	})

	it('submit falls back to the queue on a transient (5xx) failure of its direct attempt', async () => {
		mockSendOutboxEntry.mockRejectedValue({ data: { httpStatus: 500 } })
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		let outcome: Awaited<ReturnType<FieldOutboxApi['submit']>> | undefined
		await act(async () => {
			outcome = await hookResult.submit(statusEntry({ id: 'flaky-transport' }))
		})

		expect(outcome).toEqual({ kind: 'queued', accepted: true })
		expect(hookResult.entries).toHaveLength(1)
		expect(hookResult.entries[0]?.status).toBe('pending')
	})
})

describe('useFieldOutbox — account switch', () => {
	it('does not resurrect the previous account queue after a local wipe and a fresh sign-in in the same process', async () => {
		await writePoiOutbox([statusEntry({ id: 'previous-account', createdAt: 1 })])
		mockSendOutboxEntry.mockImplementation(() => new Promise(() => {})) // never resolves — nothing should attempt to send it

		const queryClient1 = new QueryClient()
		const rendererA = await renderProbe(queryClient1)
		expect(hookResult.entries).toHaveLength(1)

		// MainTabs unmounts on sign-out; the wipe that follows empties AsyncStorage
		// (`clearStorageKeys`) and then resets the module state (`resetOutbox`) —
		// see wipe-local-data.ts's STEPS order.
		await act(async () => {
			rendererA.unmount()
		})
		clearMockAsyncStorage()
		resetPoiOutboxState()
		mockSendOutboxEntry.mockReset()
		mockSendOutboxEntry.mockResolvedValue(undefined)

		// A different account signs in and re-enters an Operation: MainTabs (and this
		// hook) mounts fresh.
		const queryClient2 = new QueryClient()
		await renderProbe(queryClient2)

		expect(hookResult.entries).toEqual([])
		expect(mockSendOutboxEntry).not.toHaveBeenCalled()
	})
})
