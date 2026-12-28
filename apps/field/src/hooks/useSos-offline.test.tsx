import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import TestRenderer, { act } from 'react-test-renderer'

// The SOS button when the server cannot be reached: the phone remembers what the
// server last said, and the server's own answer has the last word.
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

// `null` stands for a server that cannot be reached: every request fails.
let mockOperation: { sosEnabled: boolean; status: string } | null = null
jest.mock('../lib/trpc', () => {
	const unreachable = () => {
		throw new Error('Network request failed')
	}
	const trpc = {
		operation: {
			get: {
				queryOptions: (input: unknown) => ({
					queryKey: ['operation.get', input],
					queryFn: async () => mockOperation ?? unreachable(),
				}),
			},
		},
		field: {
			missionContext: {
				queryOptions: (input: unknown) => ({
					queryKey: ['field.missionContext', input],
					queryFn: async () => (mockOperation ? { activeAlerts: [] } : unreachable()),
				}),
			},
		},
		alert: {
			lift: { mutationOptions: (options: object) => ({ ...options, mutationFn: jest.fn() }) },
		},
	}
	return { useTRPC: () => trpc }
})
jest.mock('./useFieldRealtimeEvent', () => ({ useFieldRealtimeEvent: () => undefined }))
jest.mock('./useSosLiftedNotice', () => ({
	useSosLiftedNotice: () => ({ shown: false, dismiss: () => undefined }),
}))

import AsyncStorage from '@react-native-async-storage/async-storage'

import { persistKnownSosOperation } from '../lib/known-sos'
import { stopPositionTracking } from '../lib/stop-tracking'
import type { FieldOutboxApi } from './useFieldOutbox'
import { type SosApi, useSos } from './useSos'

jest.mock('../lib/location', () => ({ locationProvider: { stop: jest.fn() } }))
jest.mock('../lib/notifications', () => ({
	cancelMissionNotification: jest.fn(async () => undefined),
}))

const OP = '11111111-1111-4111-8111-111111111111'

let sos: SosApi
let renderer: TestRenderer.ReactTestRenderer | null = null
let client: QueryClient | null = null

function makeOutbox(submit: FieldOutboxApi['submit']): FieldOutboxApi {
	return {
		entries: [],
		submit,
		dismiss: jest.fn(async () => undefined),
	} as unknown as FieldOutboxApi
}

// A cold start: a fresh, empty react-query cache, as after the saved one expired.
async function reopen(outbox = makeOutbox(jest.fn())) {
	await close()
	client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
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
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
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
	mockOperation = null
	;(AsyncStorage as unknown as { __clear: () => void }).__clear()
})

describe('useSos with the server out of reach', () => {
	it('shows the button with an empty cache when the SOS is known to be on', async () => {
		mockOperation = { sosEnabled: true, status: 'ACTIVE' }
		await reopen()
		expect(sos.enabled).toBe(true)

		mockOperation = null
		await reopen()

		expect(sos.enabled).toBe(true)
	})

	it('sends a SOS raised in that state through the outbox, which delivers it once the server answers', async () => {
		await persistKnownSosOperation(OP)
		const submit = jest.fn(async () => ({ kind: 'queued', accepted: true }) as const)
		await reopen(makeOutbox(submit))

		await act(async () => {
			await sos.raise()
		})

		expect(submit).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'sos-raise', operationId: OP, status: 'pending' }),
		)
	})

	it.each([
		['the SOS turned off', { sosEnabled: false, status: 'ACTIVE' }],
		['the Operation closed', { sosEnabled: true, status: 'CLOSED' }],
	])('hides the button after %s, even reopened offline', async (_label, answer) => {
		mockOperation = { sosEnabled: true, status: 'ACTIVE' }
		await reopen()
		mockOperation = answer
		await reopen()
		expect(sos.enabled).toBe(false)

		mockOperation = null
		await reopen()

		expect(sos.enabled).toBe(false)
	})

	it('forgets it once tracking stops (left the Operation, signed out, Moyen taken away)', async () => {
		await persistKnownSosOperation(OP)
		await stopPositionTracking('leave-operation')

		await reopen()

		expect(sos.enabled).toBe(false)
	})

	it('never uses what is known of another Operation', async () => {
		await persistKnownSosOperation('22222222-2222-4222-8222-222222222222')
		await reopen()
		expect(sos.enabled).toBe(false)
	})
})
