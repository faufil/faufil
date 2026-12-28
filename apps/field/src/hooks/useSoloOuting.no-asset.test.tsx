// « Partir en solo » without a Moyen, split from useSoloOuting.test.tsx (size
// ratchet), same scaffold.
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
let mockStartError: unknown = null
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
			start: {
				mutationOptions: (o: object) => ({
					...o,
					mutationFn: async () => {
						if (mockStartError) throw mockStartError
						return {}
					},
				}),
			},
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

import { NO_ACTIVE_ASSIGNMENT_MESSAGE } from '@faufil/domain'

import { SoloOutingStartSheet } from '../components/SoloOutingSheets'
import { resetPoiOutboxState } from '../lib/poi-outbox-store'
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

function Probe({ outbox, noAsset }: { outbox: FieldOutboxApi; noAsset?: boolean }) {
	solo = useSoloOuting({ operationId: OP, outbox, noAsset: !!noAsset, notificationsGranted: true })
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
	mockStartError = null
	mockStored.clear()
	resetPoiOutboxState()
	mockAnnounce.mockClear()
	mockStale.mockClear()
	mockPermissions = { notificationsDenied: false, exactAlarmMissing: false }
	mockSchedule.mockClear()
	mockScheduleAlarm.mockClear()
	mockCancel.mockClear()
})

describe('« Partir en solo » without a Moyen', () => {
	it('is not offered once the server answered « no Moyen »', async () => {
		const outbox = makeOutbox()
		await mount(outbox, <Probe outbox={outbox} noAsset />)
		expect(solo.enabled).toBe(false)
	})

	it('keeps a Sortie already running', async () => {
		mockOuting = makeOuting()
		const outbox = makeOutbox()
		await mount(outbox, <Probe outbox={outbox} noAsset />)
		expect(solo.outing?.id).toBe(OUTING_ID)
	})

	it.each([
		['unreachable', new TypeError('Network request failed')],
		[
			'no-asset',
			Object.assign(new Error(NO_ACTIVE_ASSIGNMENT_MESSAGE), {
				data: { httpStatus: 403, code: 'FORBIDDEN' },
			}),
		],
		[
			'refused',
			Object.assign(new Error('Sorties en solo are off'), {
				data: { httpStatus: 412, code: 'PRECONDITION_FAILED' },
			}),
		],
	])('says why a start failed: %s', async (expected, error) => {
		mockStartError = error
		await mount(makeOutbox())
		let started = true
		await act(async () => {
			started = await solo.start({
				plannedDurationMinutes: 60,
				checkInIntervalMinutes: 60,
				graceMinutes: 5,
			})
		})
		expect(started).toBe(false)
		expect(solo.startFailure).toBe(expected)
	})

	it.each([
		['unreachable', 'field.soloOuting.startFailed'],
		['no-asset', 'field.soloOuting.startNoAsset'],
		['refused', 'field.soloOuting.startRefused'],
	] as const)('shows the message for %s under the form', async (failure, key) => {
		const outbox = makeOutbox()
		await mount(
			outbox,
			<SoloOutingStartSheet
				visible
				onClose={() => {}}
				defaults={{ checkInIntervalMinutes: 60, graceMinutes: 5 }}
				failure={failure}
				onStart={async () => false}
			/>,
		)
		const texts = renderer?.root.findAll((node) => node.props.children === key) ?? []
		expect(texts.length).toBeGreaterThan(0)
	})
})
