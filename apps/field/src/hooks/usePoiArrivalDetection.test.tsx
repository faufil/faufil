import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import type { LocationReading } from '../lib/location/types'
import type { FieldOutboxApi } from './useFieldOutbox'
import { usePoiArrivalDetection } from './usePoiArrivalDetection'

// This hook is the direct replacement for AssetScreen's own
// Proximity effect (see AssetScreen.test.tsx's own note pointing here), moved
// so it runs regardless of which tab is active. Every test in this file renders
// only this hook, standalone — never AssetScreen/MainTabs — which is itself the
// proof that detection no longer depends on the "Moi" screen ever having mounted.

// Same fake-outbox shape every other outbox-consuming test file
// (usePoiAcknowledgeOnView.test.tsx, AssetScreen.test.tsx) uses.
const mockOutboxSubmit = jest.fn(async (_entry: unknown) => ({ kind: 'sent' as const }))
const mockOnDetected = jest.fn()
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
	poiName: string
	lat: number
	lon: number
	arrivedAt: string | null
}

let mockDestination: Destination | null = null

// The map freezes its reading in the background; this hook must not.
let mockAppActive = true
jest.mock('./useAppStateActive', () => ({ useAppStateActive: () => mockAppActive }))

// Same hoisting/live-read constraint as usePoiArrivalNotification.test.tsx's own
// trpc mock — `queryFn` reads `mockDestination` live so a later `refetchQueries`
// observes fresh data, simulating a real 15s poll resolving with a new destination.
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
				myCurrent: { queryOptions: fakeQuery('poi-current', () => mockDestination) },
			},
		}),
	}
})

const DESTINATION_LAT = 45.75
const DESTINATION_LON = 4.85

function destinationFixture(overrides: Partial<Destination> = {}): Destination {
	return {
		id: 'poi-assignment-1',
		poiName: 'Poste avancé',
		lat: DESTINATION_LAT,
		lon: DESTINATION_LON,
		arrivedAt: null,
		...overrides,
	}
}

function readingFixture(overrides: Partial<LocationReading> = {}): LocationReading {
	return {
		lat: DESTINATION_LAT,
		lon: DESTINATION_LON,
		accuracy: 10,
		heading: null,
		speed: null,
		batteryLevel: null,
		capturedAt: new Date('2026-07-26T10:00:00Z'),
		...overrides,
	}
}

// ~111km away (1° of latitude) — nowhere near ARRIVAL_PROXIMITY_METERS (50m).
const farReading = readingFixture({ lat: DESTINATION_LAT + 1 })
const closeReading = readingFixture()

function Probe(props: { operationId: string; lastReading: LocationReading | null }) {
	usePoiArrivalDetection({ ...props, outbox: stableOutbox, onDetected: mockOnDetected })
	return null
}

function tree(queryClient: QueryClient, lastReading: LocationReading | null) {
	return createElement(
		QueryClientProvider,
		{ client: queryClient },
		createElement(Probe, { operationId: 'op-1', lastReading }),
	)
}

function makeClient() {
	return new QueryClient({ defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } } })
}

async function renderProbe(lastReading: LocationReading | null, queryClient = makeClient()) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(tree(queryClient, lastReading))
	})
	await flush()
	return { renderer, queryClient }
}

async function rerender(
	renderer: TestRenderer.ReactTestRenderer,
	queryClient: QueryClient,
	lastReading: LocationReading | null,
) {
	await act(async () => {
		renderer.update(tree(queryClient, lastReading))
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
// asserting (same precedent as usePoiAcknowledgeOnView.test.tsx's own `flush`).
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

describe('usePoiArrivalDetection — automatic arrival', () => {
	it('does not submit anything with no active destination', async () => {
		await renderProbe(closeReading)

		expect(mockOutboxSubmit).not.toHaveBeenCalled()
	})

	it('submits a poi-mark-arrived entry once a position update lands within the proximity radius', async () => {
		mockDestination = destinationFixture()
		const { renderer, queryClient } = await renderProbe(null)
		expect(mockOutboxSubmit).not.toHaveBeenCalled()

		await rerender(renderer, queryClient, farReading)
		expect(mockOutboxSubmit).not.toHaveBeenCalled()

		await rerender(renderer, queryClient, closeReading)
		expect(mockOutboxSubmit).toHaveBeenCalledTimes(1)
		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'poi-mark-arrived',
				operationId: 'op-1',
				poiAssignmentId: 'poi-assignment-1',
				// The server notifies the whole crew, this phone included.
				detected: true,
			}),
		)
		// The notification doesn't wait for the server (dead zone).
		expect(mockOnDetected).toHaveBeenCalledWith({
			poiAssignmentId: 'poi-assignment-1',
			poiName: 'Poste avancé',
		})
	})

	it('detects the arrival from a reading received in the background', async () => {
		mockDestination = destinationFixture()
		mockAppActive = false
		const { renderer, queryClient } = await renderProbe(farReading)

		await rerender(renderer, queryClient, closeReading)

		expect(mockOutboxSubmit).toHaveBeenCalledTimes(1)
		expect(mockOnDetected).toHaveBeenCalledTimes(1)
	})

	it('does not re-fire on every subsequent reading once already triggered for this assignment', async () => {
		mockDestination = destinationFixture()
		const { renderer, queryClient } = await renderProbe(closeReading)
		expect(mockOutboxSubmit).toHaveBeenCalledTimes(1)

		// Another reading still within radius — the ref guard (keyed on the
		// assignment id) must prevent a second call even though the effect
		// re-runs on every lastReading change.
		await rerender(renderer, queryClient, readingFixture({ lat: DESTINATION_LAT + 0.0001 }))
		expect(mockOutboxSubmit).toHaveBeenCalledTimes(1)
	})

	it('does not submit anything when the destination has already recorded an arrival', async () => {
		mockDestination = destinationFixture({ arrivedAt: new Date().toISOString() })
		await renderProbe(closeReading)

		expect(mockOutboxSubmit).not.toHaveBeenCalled()
	})

	it('fires again for a new destination that arrives after a previous one already did', async () => {
		mockDestination = destinationFixture({ id: 'poi-assignment-1' })
		const { queryClient } = await renderProbe(closeReading)
		expect(mockOutboxSubmit).toHaveBeenCalledTimes(1)

		mockDestination = destinationFixture({ id: 'poi-assignment-2' })
		await pollAgain(queryClient)

		expect(mockOutboxSubmit).toHaveBeenCalledTimes(2)
		expect(mockOutboxSubmit.mock.calls[1][0]).toMatchObject({ poiAssignmentId: 'poi-assignment-2' })
	})
})
