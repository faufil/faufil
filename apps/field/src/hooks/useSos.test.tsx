import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import TestRenderer, { act } from 'react-test-renderer'

// Stable references (see useFieldOutbox.test.tsx: a fresh object per call makes the hook
// re-subscribe on every render).
let mockOperation: { sosEnabled: boolean; status: string } | null = null
let mockActiveAlerts: Array<{ id: string; cause: string; state: string }> = []
const mockLiftMutate = jest.fn()
jest.mock('../lib/trpc', () => {
	const trpc = {
		operation: {
			get: {
				queryOptions: (input: unknown) => ({
					queryKey: ['operation.get', input],
					queryFn: async () => mockOperation,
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
		alert: {
			lift: {
				mutationOptions: (options: Record<string, unknown>) => ({
					...options,
					mutationFn: (input: unknown) => mockLiftMutate(input),
				}),
			},
		},
	}
	return { useTRPC: () => trpc }
})

jest.mock('./useFieldRealtimeEvent', () => ({ useFieldRealtimeEvent: () => undefined }))
// The notice itself is tested in useSosLiftedNotice.test.tsx.
const mockLiftedNotice = { shown: true, dismiss: jest.fn() }
jest.mock('./useSosLiftedNotice', () => ({ useSosLiftedNotice: () => mockLiftedNotice }))

import type { FieldOutboxApi } from './useFieldOutbox'
import { type SosApi, useSos } from './useSos'

const OP = '11111111-1111-4111-8111-111111111111'

let sos: SosApi
let renderer: TestRenderer.ReactTestRenderer | null = null
let client: QueryClient | null = null

function makeOutbox(overrides: Partial<FieldOutboxApi> = {}): FieldOutboxApi {
	return {
		entries: [],
		enqueue: jest.fn(),
		cancel: jest.fn(),
		dismiss: jest.fn(async () => undefined),
		drain: jest.fn(),
		submit: jest.fn(async () => ({ kind: 'sent' }) as const),
		registerSending: jest.fn(),
		discardSending: jest.fn(),
		retrySending: jest.fn(),
		...overrides,
	} as FieldOutboxApi
}

async function mount(outbox: FieldOutboxApi, resumeTrackingNow: () => void) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } },
	})
	client = queryClient
	function Probe() {
		sos = useSos({ operationId: OP, outbox, resumeTrackingNow })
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
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

afterEach(async () => {
	// Unmounted inside `act` and the client cleared: the 15 s mission-context poll would
	// otherwise keep a timer alive and Jest would never exit.
	await act(async () => {
		renderer?.unmount()
	})
	client?.clear()
	renderer = null
	client = null
	mockOperation = null
	mockActiveAlerts = []
	mockLiftMutate.mockReset()
})

describe('useSos', () => {
	it('is disabled — no button at all — when the Operation has the SOS off', async () => {
		mockOperation = { sosEnabled: false, status: 'ACTIVE' }
		await mount(makeOutbox(), jest.fn())
		expect(sos.enabled).toBe(false)
	})

	it('is enabled on an active Operation with the SOS on', async () => {
		mockOperation = { sosEnabled: true, status: 'ACTIVE' }
		await mount(makeOutbox(), jest.fn())
		expect(sos.enabled).toBe(true)
		expect(sos.liftedNotice.shown).toBe(true)
	})

	it('ends the Pause locally first, then sends the SOS through the outbox', async () => {
		mockOperation = { sosEnabled: true, status: 'ACTIVE' }
		const calls: string[] = []
		const resume = jest.fn(() => calls.push('resume'))
		const outbox = makeOutbox({
			submit: jest.fn(async () => {
				calls.push('submit')
				return { kind: 'queued', accepted: true } as const
			}),
		})
		await mount(outbox, resume)
		await act(async () => {
			await sos.raise()
		})
		expect(calls).toEqual(['resume', 'submit'])
		expect(mockLiftedNotice.dismiss).toHaveBeenCalled()
		expect(outbox.submit).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'sos-raise', operationId: OP, status: 'pending' }),
		)
	})

	it('shows the SOS as waiting for network while the outbox still holds it', async () => {
		mockOperation = { sosEnabled: true, status: 'ACTIVE' }
		const entry = {
			kind: 'sos-raise',
			id: 'e1',
			operationId: OP,
			createdAt: 1,
			status: 'pending',
			attempts: 0,
		} as const
		await mount(makeOutbox({ entries: [entry] }), jest.fn())
		expect(sos.view).toEqual({ kind: 'queued', attempts: 0 })
	})

	it('shows the standing SOS the server holds, then lifts it by id', async () => {
		mockOperation = { sosEnabled: true, status: 'ACTIVE' }
		mockActiveAlerts = [{ id: 'a1', cause: 'sos', state: 'acknowledged' }]
		mockLiftMutate.mockResolvedValue({})
		await mount(makeOutbox(), jest.fn())
		expect(sos.view).toEqual({ kind: 'acknowledged', alertId: 'a1' })
		// No « SOS levé » while a SOS stands.
		expect(sos.liftedNotice.shown).toBe(false)
		await act(async () => {
			await sos.lift('a1')
		})
		expect(mockLiftMutate).toHaveBeenCalledWith({ id: 'a1' })
	})

	it('reports a refused SOS the server will not take and no retry can fix', async () => {
		mockOperation = { sosEnabled: true, status: 'ACTIVE' }
		const outbox = makeOutbox({
			submit: jest.fn(async () => ({ kind: 'gave-up', messageKey: 'x' }) as const),
		})
		await mount(outbox, jest.fn())
		await act(async () => {
			await sos.raise()
		})
		expect(sos.view.kind).toBe('refused')
	})

	it('flags a failed lift so the banner can say so', async () => {
		mockOperation = { sosEnabled: true, status: 'ACTIVE' }
		mockActiveAlerts = [{ id: 'a1', cause: 'sos', state: 'open' }]
		mockLiftMutate.mockRejectedValue(new Error('offline'))
		await mount(makeOutbox(), jest.fn())
		await act(async () => {
			await sos.lift('a1')
		})
		expect(sos.liftFailed).toBe(true)
	})
})
