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
let mockPressListener: ((data: Record<string, unknown> | undefined) => void) | null = null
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
		onNotificationPress: (listener: (data: Record<string, unknown> | undefined) => void) => {
			mockPressListener = listener
			return () => {}
		},
	},
}))

import { SoloOutingStartSheet } from '../components/SoloOutingSheets'
import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import { readPoiOutbox, resetPoiOutboxState, writePoiOutbox } from '../lib/poi-outbox-store'
import { keepSoloAnswer } from '../lib/solo-answer'
import { saveSoloOuting } from '../lib/solo-outing-store'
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
	mockPressListener = null
	mockPermissions = { notificationsDenied: false, exactAlarmMissing: false }
	mockSchedule.mockClear()
	mockScheduleAlarm.mockClear()
	mockCancel.mockClear()
})

const pendingEntry = (overrides: Record<string, unknown>) => ({
	id: 'e1',
	operationId: OP,
	soloOutingId: OUTING_ID,
	createdAt: 1,
	status: 'pending',
	attempts: 0,
	...overrides,
})

describe('useSoloOuting', () => {
	it('offers nothing when the Operation does not allow Sorties en solo', async () => {
		mockOperation = { soloOutingEnabled: false, status: 'ACTIVE' }
		await mount(makeOutbox())
		expect(solo.enabled).toBe(false)
	})

	it('pre-fills the start form from the Operation', async () => {
		await mount(makeOutbox())
		expect(solo.enabled).toBe(true)
		expect(solo.defaults).toEqual({ checkInIntervalMinutes: 45, graceMinutes: 7 })
	})

	it('schedules the question at the deadline and the repeated alarm after the grace delay', async () => {
		mockOuting = makeOuting()
		await mount(makeOutbox())
		expect(mockSchedule).toHaveBeenCalledTimes(1)
		expect(mockSchedule.mock.calls[0]?.[0]).toMatchObject({
			title: 'field.soloOuting.reminderTitle',
		})
		expect(mockScheduleAlarm).toHaveBeenCalledTimes(5)
	})

	it('asks « Sortie terminée ? » when the deadline is the planned end', async () => {
		const end = inMinutes(30)
		mockOuting = makeOuting({ plannedEndAt: end, nextCheckInDueAt: end })
		await mount(makeOutbox())
		expect(mockSchedule.mock.calls[0]?.[0]).toMatchObject({
			title: 'field.soloOuting.endReminderTitle',
		})
	})

	it('shifts the reminders by an announced absence of network', async () => {
		const until = inMinutes(150)
		mockOuting = makeOuting({ noNetworkUntil: until })
		await mount(makeOutbox())
		const scheduled = mockSchedule.mock.calls[0]?.[0] as { atMs: number }
		expect(scheduled.atMs).toBe(new Date(until).getTime())
	})

	it('keeps reminding during a Pause: the Pause is not an input of the schedule', async () => {
		mockOuting = makeOuting()
		await mount(makeOutbox())
		// useSoloOuting takes no tracking state at all: nothing a Pause could switch off.
		expect(mockSchedule).toHaveBeenCalled()
	})

	it('answers locally first, stops the alarm and sends the Check-in through the outbox', async () => {
		mockOuting = makeOuting()
		const outbox = makeOutbox()
		await mount(outbox)
		mockCancel.mockClear()
		await act(async () => {
			await solo.checkIn()
		})
		expect(mockCancel).toHaveBeenCalled()
		expect(outbox.submit).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'solo-check-in',
				operationId: OP,
				soloOutingId: OUTING_ID,
				status: 'pending',
			}),
		)
	})

	it('moves the reminders on a Check-in whose delivery still waits for the network', async () => {
		mockOuting = makeOuting()
		const outbox = makeOutbox({
			entries: [],
			submit: jest.fn(async () => ({ kind: 'queued', accepted: true }) as const),
		})
		await mount(outbox)
		mockSchedule.mockClear()
		await act(async () => {
			await solo.checkIn()
		})
		// Next question one interval after the answer, not at the old deadline.
		const scheduled = mockSchedule.mock.calls[0]?.[0] as { atMs: number }
		expect(scheduled.atMs).toBeGreaterThan(Date.now() + 59 * 60_000)
	})

	it('treats the notification button as the answer', async () => {
		mockOuting = makeOuting()
		const outbox = makeOutbox()
		await mount(outbox)
		await act(async () => {
			mockPressListener?.({ action: 'solo-check-in' })
		})
		expect(outbox.submit).toHaveBeenCalledWith(expect.objectContaining({ kind: 'solo-check-in' }))
	})

	// The 3 s wait itself is useCheckInPendingShown's own test.
	it('says the Check-in is waiting while the outbox holds it with no network', async () => {
		mockOuting = makeOuting()
		recordTransport(false)
		const entry = pendingEntry({ kind: 'solo-check-in', capturedAt: 1 })
		await mount(makeOutbox({ entries: [entry] as never }))
		expect(solo.checkInPending).toBe(true)
		__resetLiaisonForTests()
	})

	it('ending cancels every local reminder and queues the end', async () => {
		mockOuting = makeOuting()
		const outbox = makeOutbox()
		await mount(outbox)
		mockCancel.mockClear()
		await act(async () => {
			await solo.end()
		})
		expect((mockCancel.mock.calls[0]?.[0] as string[]).length).toBe(6)
		expect(outbox.submit).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'solo-end', soloOutingId: OUTING_ID }),
		)
	})

	it('cancels the reminders when the Sortie is ended elsewhere', async () => {
		mockOuting = makeOuting()
		await mount(makeOutbox())
		mockCancel.mockClear()
		mockOuting = null
		await act(async () => {
			await client?.invalidateQueries()
		})
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0))
		})
		expect(mockCancel).toHaveBeenCalled()
	})

	it('rings right away when the missed deadline is already past', async () => {
		mockOuting = makeOuting({ nextCheckInDueAt: inMinutes(-30) })
		await mount(makeOutbox())
		expect(solo.overdue).toBe(true)
		expect(mockSchedule).not.toHaveBeenCalled()
		const first = mockScheduleAlarm.mock.calls[0]?.[0] as { atMs: number }
		expect(first.atMs).toBeLessThan(Date.now() + 5_000)
		expect(mockScheduleAlarm).toHaveBeenCalledTimes(5)
	})

	it('says so when the phone refuses a reminder', async () => {
		mockOuting = makeOuting()
		mockSchedule.mockImplementationOnce(async () => false as never)
		await mount(makeOutbox())
		expect(solo.remindersFailed).toBe(true)
	})

	it('reports a missing exact alarm permission', async () => {
		mockOuting = makeOuting()
		mockPermissions = { notificationsDenied: false, exactAlarmMissing: true }
		await mount(makeOutbox())
		expect(solo.exactAlarmMissing).toBe(true)
	})

	it('keeps an answer still in the outbox across a remount', async () => {
		mockOuting = makeOuting({ nextCheckInDueAt: inMinutes(-1) })
		const entry = pendingEntry({ kind: 'solo-check-in', capturedAt: Date.now() })
		await mount(makeOutbox({ entries: [entry] as never }))
		expect(solo.overdue).toBe(false)
	})

	it('shows the Sortie kept on the phone, and takes its button, with no server', async () => {
		await saveSoloOuting(OP, makeOuting() as never)
		mockOffline = true
		const outbox = makeOutbox()
		await mount(outbox)
		expect(solo.outing?.id).toBe(OUTING_ID)
		await act(async () => {
			mockPressListener?.({ action: 'solo-check-in', soloOutingId: OUTING_ID })
		})
		expect(outbox.submit).toHaveBeenCalledWith(expect.objectContaining({ kind: 'solo-check-in' }))
	})

	it('sends the answer kept by the background handler', async () => {
		await keepSoloAnswer({ action: 'solo-check-in', soloOutingId: OUTING_ID })
		mockOuting = makeOuting()
		const outbox = makeOutbox()
		await mount(outbox)
		expect(outbox.submit).toHaveBeenCalledTimes(1)
		expect(outbox.submit).toHaveBeenCalledWith(expect.objectContaining({ kind: 'solo-check-in' }))
	})

	it('cancels the triggers of a Sortie that ended while the app was closed', async () => {
		await mount(makeOutbox())
		expect(mockStale).toHaveBeenCalledWith(OP, null)
	})

	it('keeps the Sortie and its reminders when the server refused the end', async () => {
		mockOuting = makeOuting()
		const entry = pendingEntry({ kind: 'solo-end', status: 'failed' })
		await mount(makeOutbox({ entries: [entry] as never }))
		expect(solo.outing?.id).toBe(OUTING_ID)
		expect(mockSchedule).toHaveBeenCalled()
	})

	it('ignores the pending end of an earlier Sortie', async () => {
		mockOuting = makeOuting()
		const entry = pendingEntry({ kind: 'solo-end', soloOutingId: 'earlier' })
		await mount(makeOutbox({ entries: [entry] as never }))
		expect(solo.outing?.id).toBe(OUTING_ID)
	})

	it('counts only the Check-ins still on their way for the Sortie shown', async () => {
		mockOuting = makeOuting()
		const entries = [
			pendingEntry({ kind: 'solo-check-in', capturedAt: 1, status: 'failed' }),
			pendingEntry({ kind: 'solo-check-in', capturedAt: 1, soloOutingId: 'earlier' }),
		]
		await mount(makeOutbox({ entries: entries as never }))
		expect(solo.checkInPending).toBe(false)
	})
})

describe('announcing no network after an answer', () => {
	const queuedCheckIn = () =>
		pendingEntry({ kind: 'solo-check-in', capturedAt: Date.now() }) as never

	it('is refused while a Check-in still waits for the network', async () => {
		mockOuting = makeOuting()
		await writePoiOutbox([queuedCheckIn()])
		await mount(makeOutbox())
		let done = true
		await act(async () => {
			done = await solo.announceNoNetwork(120)
		})
		expect(done).toBe(false)
		expect(solo.announceFailed).toBe('check-in-pending')
		expect(mockAnnounce).not.toHaveBeenCalled()
	})

	it('sends the waiting Check-in first', async () => {
		mockOuting = makeOuting()
		await writePoiOutbox([queuedCheckIn()])
		const drain = jest.fn(async () => {
			expect(mockAnnounce).not.toHaveBeenCalled()
			await writePoiOutbox([])
		})
		await mount(makeOutbox({ drain }))
		await act(async () => {
			await solo.announceNoNetwork(120)
		})
		expect(drain).toHaveBeenCalled()
		expect(mockAnnounce).toHaveBeenCalledTimes(1)
		expect(readPoiOutbox()).toEqual([])
	})
})

describe('SoloOutingStartSheet', () => {
	it('takes the Operation defaults when opened, even if they arrived after the mount', async () => {
		const onStart = jest.fn(async () => true)
		const sheet = (visible: boolean, checkInIntervalMinutes: number, graceMinutes: number) => (
			<SoloOutingStartSheet
				visible={visible}
				onClose={() => {}}
				defaults={{ checkInIntervalMinutes, graceMinutes }}
				failure={null}
				onStart={onStart}
			/>
		)
		await mount(makeOutbox(), sheet(false, 60, 5))
		await act(async () => {
			renderer?.update(sheet(true, 45, 7))
		})
		await act(async () => {
			renderer?.root.findAllByProps({ testID: 'solo-start-confirm' })[0]?.props.onPress()
		})
		expect(onStart).toHaveBeenCalledWith(
			expect.objectContaining({ checkInIntervalMinutes: 45, graceMinutes: 7 }),
		)
	})
})

describe('a Sortie whose end waits for the network', () => {
	it.each([true, false])(
		'is waiting, with no Sortie left to act on (Sorties en solo allowed: %s)',
		async (soloOutingEnabled) => {
			mockOperation = { soloOutingEnabled, status: 'ACTIVE' }
			mockOuting = makeOuting()
			await mount(makeOutbox({ entries: [pendingEntry({ kind: 'solo-end' })] as never }))
			expect(solo.endQueued).toBe(true)
			expect(solo.outing).toBeNull()
		},
	)

	it('stops waiting once the server refused the end', async () => {
		mockOuting = makeOuting()
		const entry = pendingEntry({ kind: 'solo-end', status: 'failed' })
		await mount(makeOutbox({ entries: [entry] as never }))
		expect(solo.endQueued).toBe(false)
		expect(solo.outing?.id).toBe(OUTING_ID)
	})
})
