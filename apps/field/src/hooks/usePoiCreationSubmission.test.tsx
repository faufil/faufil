import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

// Same in-memory AsyncStorage fake as useFieldOutbox.test.tsx — the guard under test
// (`hasOutstandingEntries(readPoiOutbox())`) reads the real `poi-outbox-store.ts` module,
// not this file's own `outbox` stub, so it needs the real store behind it rather than a
// mocked one. Imported first so its own `jest.mock(...)` registers before anything below
// transitively requires the real module.
import { clearMockAsyncStorage } from '../lib/async-storage-fake.test-helpers'

// Same hoisting constraint as this app's other trpc mocks (CreatePoiSheet.test.tsx) —
// only `mock`-prefixed outer bindings are reachable from inside jest.mock(). Forwards
// the real onSuccess/onError (unlike a bare `() => ({...})` mock) so this hook's actual
// logic runs against a mocked network call.
const mockCreatePoiFn = jest.fn()
jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		poi: {
			create: { mutationOptions: (opts: object) => ({ mutationFn: mockCreatePoiFn, ...opts }) },
			list: { queryKey: (input: unknown) => ['poi.list', input] },
		},
	}),
}))

import type { PendingPoi } from '../lib/pending-poi'
import { IDLE } from '../lib/poi-creation-flow'
import type { OutboxEntry } from '../lib/poi-outbox'
import { resetPoiOutboxState, writePoiOutbox } from '../lib/poi-outbox-store'
import { EMPTY_TOAST_QUEUE } from '../lib/toast-queue'
import type { FieldOutboxApi } from './useFieldOutbox'
import { usePoiCreationSubmission } from './usePoiCreationSubmission'

const mockOutboxEnqueue = jest.fn(async (_entry: OutboxEntry) => true)
const mockOutboxRegisterSending = jest.fn(async (_entry: OutboxEntry) => ({ accepted: true }))
const mockOutboxDiscardSending = jest.fn(async (_id: string) => {})
const mockOutboxRetrySending = jest.fn(async (_id: string) => {})
// A stable reference, same precedent as AssetScreen.test.tsx's own module-level
// `outbox` — mutating `.entries` directly between tests, no state of its own.
const outbox: FieldOutboxApi = {
	entries: [],
	enqueue: mockOutboxEnqueue,
	cancel: jest.fn(async () => true),
	dismiss: jest.fn(async () => {}),
	retry: jest.fn(async () => {}),
	drain: jest.fn(async () => {}),
	submit: jest.fn(async () => ({ kind: 'sent' as const })),
	registerSending: mockOutboxRegisterSending,
	discardSending: mockOutboxDiscardSending,
	retrySending: mockOutboxRetrySending,
}

const POI_TYPE = { icon: 'Flag' as const, color: '#1d4ed8', name: 'Point d’eau' }
const PAYLOAD = {
	name: 'Point de rassemblement',
	poiTypeId: 'type-1',
	lat: 48.85,
	lon: 2.35,
	dangerous: false,
}

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let hookResult: ReturnType<typeof usePoiCreationSubmission>

function Probe({ operationId }: { operationId: string }) {
	const [, setPendingPois] = useState<PendingPoi[]>([])
	const [, setToasts] = useState(EMPTY_TOAST_QUEUE)
	const [, setPoiFlow] = useState(IDLE)
	hookResult = usePoiCreationSubmission({
		operationId,
		outbox,
		setPendingPois,
		setToasts,
		setPoiFlow,
	})
	return null
}

async function renderProbe(queryClient: QueryClient) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			<I18nextProvider i18n={i18n}>
				<QueryClientProvider client={queryClient}>
					<Probe operationId="op-1" />
				</QueryClientProvider>
			</I18nextProvider>,
		)
	})
	return renderer
}

beforeEach(() => {
	jest.clearAllMocks()
	mockOutboxEnqueue.mockClear()
	mockOutboxEnqueue.mockResolvedValue(true)
	mockOutboxRegisterSending.mockClear()
	mockOutboxRegisterSending.mockResolvedValue({ accepted: true })
	mockOutboxDiscardSending.mockClear()
	mockOutboxRetrySending.mockClear()
	outbox.entries = []
	resetPoiOutboxState()
	clearMockAsyncStorage()
})

describe('usePoiCreationSubmission — ordering', () => {
	it('queues a new creation instead of attempting it directly when an older write is still outstanding', async () => {
		// The guard reads the real store (`readPoiOutbox`), not this file's own
		// `outbox.entries` stub: seeding that instead of the store used to leave the guard
		// blind to a lag between the two, the gap this test guards.
		await writePoiOutbox([
			{
				id: 'older-write',
				kind: 'asset-set-status',
				operationId: 'op-1',
				statusId: 'status-unavailable',
				createdAt: 1,
				status: 'pending',
				attempts: 0,
			},
		])
		const queryClient = new QueryClient({ defaultOptions: { mutations: { gcTime: 0 } } })
		await renderProbe(queryClient)

		await act(async () => {
			hookResult.submitPoiCreation('client-1', PAYLOAD, POI_TYPE)
			await Promise.resolve()
		})

		expect(mockCreatePoiFn).not.toHaveBeenCalled()
		expect(mockOutboxRegisterSending).not.toHaveBeenCalled()
		expect(mockOutboxEnqueue).toHaveBeenCalledTimes(1)
		expect(mockOutboxEnqueue.mock.calls[0][0]).toMatchObject({
			id: 'client-1',
			kind: 'poi-create',
			attempts: 0,
			status: 'pending',
		})
	})

	it('still attempts the mutation directly when nothing is outstanding, registering it as sending first', async () => {
		mockCreatePoiFn.mockResolvedValue({ id: 'server-poi-1' })
		const queryClient = new QueryClient({ defaultOptions: { mutations: { gcTime: 0 } } })
		await renderProbe(queryClient)

		await act(async () => {
			hookResult.submitPoiCreation('client-2', PAYLOAD, POI_TYPE)
			await Promise.resolve()
		})

		expect(mockCreatePoiFn).toHaveBeenCalledTimes(1)
		expect(mockOutboxEnqueue).not.toHaveBeenCalled()
		// Registered *before* the mutation fires, not after: this is what lets a
		// concurrent `submitPoiCreation`/`submit` call see it in flight via
		// `hasOutstandingEntries` instead of also racing a direct attempt past it.
		expect(mockOutboxRegisterSending).toHaveBeenCalledTimes(1)
		expect(mockOutboxRegisterSending.mock.calls[0][0]).toMatchObject({
			id: 'client-2',
			kind: 'poi-create',
			attempts: 0,
			status: 'pending',
		})
		expect(mockOutboxDiscardSending).toHaveBeenCalledWith('client-2')
	})

	it('still falls back to the queue when a direct attempt fails for a retryable reason', async () => {
		mockCreatePoiFn.mockRejectedValue({ data: { httpStatus: 500 } })
		const queryClient = new QueryClient({
			defaultOptions: { mutations: { gcTime: 0, retry: false } },
		})
		await renderProbe(queryClient)

		await act(async () => {
			hookResult.submitPoiCreation('client-3', PAYLOAD, POI_TYPE)
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(mockCreatePoiFn).toHaveBeenCalledTimes(1)
		expect(mockOutboxRegisterSending).toHaveBeenCalledTimes(1)
		// The entry is already in the queue from `registerSending` above;
		// `retrySending` leaves it there rather than `enqueue` adding a second entry under
		// the same client id.
		expect(mockOutboxEnqueue).not.toHaveBeenCalled()
		expect(mockOutboxRetrySending).toHaveBeenCalledWith('client-3')
	})
})
