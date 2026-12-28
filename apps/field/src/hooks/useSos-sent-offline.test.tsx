import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import TestRenderer, { act } from 'react-test-renderer'

// A SOS the server already holds stays on screen when the app is reopened with the
// server out of reach; the server's next answer has the last word.
jest.mock('@react-native-async-storage/async-storage', () => {
	let store: Record<string, string> = {}
	return {
		__esModule: true,
		default: {
			getItem: jest.fn(async (key: string) => store[key] ?? null),
			setItem: jest.fn(async (key: string, value: string) => {
				store[key] = value
			}),
			removeItem: jest.fn(async (key: string) => {
				delete store[key]
			}),
			__clear: () => {
				store = {}
			},
		},
	}
})

type Alert = { id: string; cause: string; state: string }
// `null` stands for a server that cannot be reached: every request fails.
let mockAlerts: Alert[] | null = null
jest.mock('../lib/trpc', () => {
	const unreachable = () => {
		throw new Error('Network request failed')
	}
	const trpc = {
		operation: {
			get: {
				queryOptions: (input: unknown) => ({
					queryKey: ['operation.get', input],
					queryFn: async () =>
						mockAlerts ? { sosEnabled: true, status: 'ACTIVE' } : unreachable(),
				}),
			},
		},
		field: {
			missionContext: {
				queryOptions: (input: unknown) => ({
					queryKey: ['field.missionContext', input],
					queryFn: async () => (mockAlerts ? { activeAlerts: mockAlerts } : unreachable()),
				}),
			},
		},
		alert: {
			lift: {
				mutationOptions: (options: object) => ({
					...options,
					mutationFn: async () => (mockAlerts ? { id: 'a1' } : unreachable()),
				}),
			},
		},
	}
	return { useTRPC: () => trpc }
})
jest.mock('./useFieldRealtimeEvent', () => ({ useFieldRealtimeEvent: () => undefined }))
jest.mock('./useSosLiftedNotice', () => ({
	useSosLiftedNotice: () => ({ shown: false, dismiss: () => undefined }),
}))
jest.mock('../lib/location', () => ({ locationProvider: { stop: jest.fn() } }))
jest.mock('../lib/notifications', () => ({
	cancelMissionNotification: jest.fn(async () => undefined),
}))

import AsyncStorage from '@react-native-async-storage/async-storage'

import { type OutboxTrpcClient, sendOutboxEntry } from '../lib/outbox-send'
import { persistOwnSos } from '../lib/own-sos'
import { stopPositionTracking } from '../lib/stop-tracking'
import type { FieldOutboxApi } from './useFieldOutbox'
import { type SosApi, useSos } from './useSos'

const OP = '11111111-1111-4111-8111-111111111111'
const OTHER_OP = '22222222-2222-4222-8222-222222222222'

let sos: SosApi
let renderer: TestRenderer.ReactTestRenderer | null = null
let client: QueryClient | null = null

const outbox = {
	entries: [],
	submit: jest.fn(),
	dismiss: jest.fn(async () => undefined),
} as unknown as FieldOutboxApi

async function settle() {
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

// A cold start: a fresh, empty react-query cache (`field.missionContext` is never persisted).
async function reopen() {
	await close()
	client = new QueryClient({
		defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
	})
	const queryClient = client
	function Probe() {
		sos = useSos({ operationId: OP, outbox, resumeTrackingNow: () => undefined })
		return null
	}
	await act(async () => {
		renderer = TestRenderer.create(
			<QueryClientProvider client={queryClient}>
				<Probe />
			</QueryClientProvider>,
		)
	})
	await settle()
	await settle()
}

async function close() {
	await act(async () => {
		renderer?.unmount()
	})
	client?.clear()
	renderer = null
	client = null
}

afterEach(async () => {
	await close()
	mockAlerts = null
	;(AsyncStorage as unknown as { __clear: () => void }).__clear()
})

describe('useSos, a SOS already sent, reopened without a server', () => {
	it('shows the SOS sent, not the red button, with an empty cache', async () => {
		mockAlerts = [{ id: 'a1', cause: 'sos', state: 'open' }]
		await reopen()
		expect(sos.view).toEqual({ kind: 'sent', alertId: 'a1' })

		mockAlerts = null
		await reopen()

		expect(sos.view).toEqual({ kind: 'sent', alertId: 'a1', unconfirmed: true })
		expect(sos.enabled).toBe(true)
	})

	it('shows it when the app closed right after sending, before any mission context read', async () => {
		const trpcClient = {
			alert: { raiseSos: { mutate: async () => ({ id: 'a1', state: 'open' }) } },
		} as unknown as OutboxTrpcClient
		await sendOutboxEntry(trpcClient, {
			kind: 'sos-raise',
			id: 'entry-1',
			operationId: OP,
			createdAt: 1,
			status: 'pending',
			attempts: 0,
		})

		await reopen()

		expect(sos.view).toEqual({ kind: 'sent', alertId: 'a1', unconfirmed: true })
	})

	it('shows it acknowledged when it was taken before the outage', async () => {
		mockAlerts = [{ id: 'a1', cause: 'sos', state: 'acknowledged' }]
		await reopen()
		mockAlerts = null
		await reopen()

		expect(sos.view).toEqual({ kind: 'acknowledged', alertId: 'a1', unconfirmed: true })
	})

	it('drops it as soon as the server says it was lifted, and it does not come back', async () => {
		await persistOwnSos({ operationId: OP, alertId: 'a1', acknowledged: false, savedAt: 1 })
		await reopen()
		expect(sos.view.kind).toBe('sent')

		mockAlerts = []
		await act(async () => {
			await client?.invalidateQueries()
		})
		await settle()
		expect(sos.view).toEqual({ kind: 'none' })

		mockAlerts = null
		await reopen()
		expect(sos.view).toEqual({ kind: 'none' })
	})

	it('says the lift failed and keeps the SOS on screen when lifting without a server', async () => {
		await persistOwnSos({ operationId: OP, alertId: 'a1', acknowledged: false, savedAt: 1 })
		await reopen()

		await act(async () => {
			await sos.lift('a1')
		})

		expect(sos.liftFailed).toBe(true)
		expect(sos.view.kind).toBe('sent')
	})

	it.each([['sign-out'], ['leave-operation'], ['local-wipe']] as const)(
		'keeps nothing after %s',
		async (reason) => {
			await persistOwnSos({ operationId: OP, alertId: 'a1', acknowledged: false, savedAt: 1 })
			await stopPositionTracking(reason)

			await reopen()

			expect(sos.view).toEqual({ kind: 'none' })
		},
	)

	it("never shows another Operation's SOS", async () => {
		await persistOwnSos({ operationId: OTHER_OP, alertId: 'a1', acknowledged: false, savedAt: 1 })
		await reopen()
		expect(sos.view).toEqual({ kind: 'none' })
	})
})
