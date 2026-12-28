import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import TestRenderer, { act } from 'react-test-renderer'

// A stable `t`, like the real one: the reminders effect depends on it, and an unmocked
// react-i18next hands out a new function on every render (a second, spurious scheduling).
jest.mock('react-i18next', () => {
	const t = (key: string) => key
	return { useTranslation: () => ({ t, i18n: { language: 'fr' } }) }
})

let mockOperation: Record<string, unknown> | null = null
let mockOuting: Record<string, unknown> | null = null
let mockOffline = false
const mockStored = new Map<string, string>()
jest.mock('@react-native-async-storage/async-storage', () => ({
	__esModule: true,
	default: {
		getItem: async (key: string) => mockStored.get(key) ?? null,
		setItem: async (key: string, value: string) => {
			mockStored.set(key, value)
		},
		removeItem: async (key: string) => {
			mockStored.delete(key)
		},
	},
}))
const mockAnnounce = jest.fn(async () => ({}))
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
					queryFn: async () => {
						if (mockOffline) throw new Error('offline')
						return { activeAlerts: [], soloOuting: mockOuting }
					},
				}),
			},
		},
		soloOuting: {
			start: { mutationOptions: (o: object) => ({ ...o, mutationFn: async () => ({}) }) },
			announceNoNetwork: {
				mutationOptions: (o: object) => ({ ...o, mutationFn: () => mockAnnounce() }),
			},
		},
	}
	return { useTRPC: () => trpc }
})
jest.mock('./useFieldRealtimeEvent', () => ({ useFieldRealtimeEvent: () => undefined }))

const mockSchedule = jest.fn(async (..._args: unknown[]) => undefined)
const mockScheduleAlarm = jest.fn(async (..._args: unknown[]) => undefined)
const mockCancel = jest.fn(async (..._ids: unknown[]) => undefined)
jest.mock('../lib/notifications/solo-outing', () => ({
	SOLO_CHECK_IN_ACTION_ID: 'solo-check-in',
	ensureSoloOutingChannels: async () => 'solo-alarm-v2',
	scheduleSoloReminder: (...args: unknown[]) => mockSchedule(...args),
	scheduleSoloAlarm: (...args: unknown[]) => mockScheduleAlarm(...args),
	cancelSoloNotifications: (...args: unknown[]) => mockCancel(...args),
	cancelStaleSoloNotifications: (...args: unknown[]) => mockStale(...args),
}))
const mockStale = jest.fn(async (..._args: unknown[]) => undefined)
let mockPermissions = { notificationsDenied: false, exactAlarmMissing: false }
jest.mock('../lib/notifications/reminder-health', () => ({
	checkReminderPermissions: async () => mockPermissions,
	dismissDisplayed: async () => undefined,
	logPendingTriggers: async () => undefined,
}))
// The hook keeps the location SDK awake during a Sortie; the provider is native.
const mockSetSoloOutingAwake = jest.fn(async (_awake: boolean) => undefined)
jest.mock('../lib/location', () => ({
	locationProvider: {
		setSoloOutingAwake: (awake: boolean) => mockSetSoloOutingAwake(awake),
	},
}))
jest.mock('../lib/notifications', () => ({
	notificationProvider: {
		getInitialNotificationData: async () => undefined,
		onNotificationPress: () => () => {},
	},
}))

import { resetPoiOutboxState } from '../lib/poi-outbox-store'
import { alarmNotificationIds, reminderNotificationId } from '../lib/solo-outing-schedule'
import type { FieldOutboxApi } from './useFieldOutbox'
import { type SoloOutingApi, useSoloOuting } from './useSoloOuting'

const OP = '11111111-1111-4111-8111-111111111111'
const OUTING_ID = '22222222-2222-4222-8222-222222222222'

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()

function makeOuting(overrides: Record<string, unknown> = {}) {
	return {
		id: OUTING_ID,
		plannedEndAt: inMinutes(240),
		checkInIntervalMinutes: 60,
		graceMinutes: 5,
		nextCheckInDueAt: inMinutes(30),
		noNetworkUntil: null,
		lastCheckInAt: null,
		...overrides,
	}
}

let solo: SoloOutingApi
let renderer: TestRenderer.ReactTestRenderer | null = null
let client: QueryClient | null = null

function makeOutbox(overrides: Partial<FieldOutboxApi> = {}): FieldOutboxApi {
	return {
		entries: [],
		submit: jest.fn(async () => ({ kind: 'sent' }) as const),
		drain: jest.fn(async () => undefined),
		...overrides,
	} as unknown as FieldOutboxApi
}

function Probe({ outbox }: { outbox: FieldOutboxApi }) {
	solo = useSoloOuting({ operationId: OP, outbox, noAsset: false, notificationsGranted: true })
	return null
}

async function mount(
	outbox: FieldOutboxApi,
	element: React.ReactElement = <Probe outbox={outbox} />,
) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } },
	})
	client = queryClient
	await act(async () => {
		renderer = TestRenderer.create(
			<QueryClientProvider client={queryClient}>{element}</QueryClientProvider>,
		)
	})
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

beforeEach(() => {
	mockOperation = {
		soloOutingEnabled: true,
		status: 'ACTIVE',
		soloCheckInIntervalMinutes: 45,
		soloGraceMinutes: 7,
	}
})

afterEach(async () => {
	await act(async () => {
		renderer?.unmount()
	})
	client?.clear()
	renderer = null
	client = null
	mockOperation = null
	mockOuting = null
	mockOffline = false
	mockStored.clear()
	resetPoiOutboxState()
	mockAnnounce.mockClear()
	mockStale.mockClear()
	mockPermissions = { notificationsDenied: false, exactAlarmMissing: false }
	mockSchedule.mockClear()
	mockScheduleAlarm.mockClear()
	mockCancel.mockClear()
})

// The closure of the Operation ends the Sortie on the server; the phone
// stops ringing at once and says why, even once the refreshed context shows no Sortie.
describe('a Sortie ended by the closure of its Operation', () => {
	async function refetch() {
		await act(async () => {
			await client?.invalidateQueries()
			await new Promise((resolve) => setTimeout(resolve, 0))
		})
	}

	async function closeOperation() {
		mockOperation = { ...mockOperation, status: 'CLOSED' }
		await refetch()
	}

	it('cancels the reminders and the alarm, and says the Operation is closed', async () => {
		mockOuting = makeOuting()
		await mount(makeOutbox())
		expect(solo.outing).not.toBeNull()
		mockCancel.mockClear()

		await closeOperation()
		expect(solo.outing).toBeNull()
		expect(solo.endedByClosure).toBe(true)
		const cancelled = mockCancel.mock.calls.flat(2)
		expect(cancelled).toEqual(
			expect.arrayContaining([
				reminderNotificationId(OUTING_ID),
				...alarmNotificationIds(OUTING_ID),
			]),
		)

		mockOuting = null
		await refetch()
		expect(solo.endedByClosure).toBe(true)
	})

	// The context can lose the Sortie (an `alert.changed`, its own poll) before
	// `operation.get` reads CLOSED. The reason must not depend on which answer comes first.
	it('says the Operation is closed when the Sortie leaves the context first', async () => {
		mockOuting = makeOuting()
		await mount(makeOutbox())
		expect(solo.outing).not.toBeNull()

		mockOuting = null
		mockOperation = { ...mockOperation, status: 'CLOSED' }
		await act(async () => {
			await client?.invalidateQueries({ queryKey: ['field.missionContext'] })
			await new Promise((resolve) => setTimeout(resolve, 0))
		})
		await closeOperation()
		expect(solo.outing).toBeNull()
		expect(solo.endedByClosure).toBe(true)
	})

	it('says nothing about the closure when the PC ended the Sortie before it', async () => {
		mockOuting = makeOuting()
		await mount(makeOutbox())

		mockOuting = null
		await act(async () => {
			await client?.invalidateQueries({ queryKey: ['field.missionContext'] })
			await new Promise((resolve) => setTimeout(resolve, 0))
		})
		await closeOperation()
		expect(solo.endedByClosure).toBe(false)
	})

	it('says nothing about a Sortie when none was running', async () => {
		await mount(makeOutbox())
		await closeOperation()
		expect(solo.endedByClosure).toBe(false)
	})
})
