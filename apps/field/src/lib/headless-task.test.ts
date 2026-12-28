const mockLoadActiveOperationId = jest.fn()
jest.mock('./active-operation', () => ({
	loadActiveOperationId: (...args: unknown[]) => mockLoadActiveOperationId(...args),
}))

const mockLoadCachedToken = jest.fn()
const mockGetAuthToken = jest.fn()
jest.mock('./auth-client', () => ({
	loadCachedToken: (...args: unknown[]) => mockLoadCachedToken(...args),
	getAuthToken: (...args: unknown[]) => mockGetAuthToken(...args),
}))

const mockLoadStoredSelection = jest.fn()
const mockResolveProfile = jest.fn()
jest.mock('./server-profile', () => ({
	loadStoredSelection: (...args: unknown[]) => mockLoadStoredSelection(...args),
	resolveProfile: (...args: unknown[]) => mockResolveProfile(...args),
}))

const mockCreateFieldTrpcClient = jest.fn()
jest.mock('./trpc', () => ({
	createFieldTrpcClient: (...args: unknown[]) => mockCreateFieldTrpcClient(...args),
}))

// `toReading` is the provider's own `start()` mapper; mocked, since this file only
// checks that headlessTask calls it and forwards the result.
const mockToReading = jest.fn()
// `acceptedCount` is the provider's own `onHttp` "did the server retain this batch"
// reader, reused verbatim by the `http` headless event, so it's mocked here too.
const mockAcceptedCount = jest.fn()
jest.mock('./location/transistorsoft-provider', () => ({
	toReading: (...args: unknown[]) => mockToReading(...args),
	acceptedCount: (...args: unknown[]) => mockAcceptedCount(...args),
}))

// The mission-notification side effects. `buildMissionNotification` is pure and
// deliberately NOT mocked, so the test exercises the real view it produces; only the
// native display/i18n edges are stubbed.
const mockRenderTrackingNotifications = jest.fn()
const mockEnsureMissionNotificationChannel = jest.fn()
jest.mock('./notifications/tracking-render', () => ({
	renderTrackingNotifications: (...args: unknown[]) => mockRenderTrackingNotifications(...args),
}))
jest.mock('./notifications', () => ({
	ensureMissionNotificationChannel: () => mockEnsureMissionNotificationChannel(),
}))

const mockLoadMissionContext = jest.fn()
const mockPersistMissionContext = jest.fn()
jest.mock('./mission-context', () => ({
	loadMissionContext: (...args: unknown[]) => mockLoadMissionContext(...args),
	persistMissionContext: (...args: unknown[]) => mockPersistMissionContext(...args),
}))

const mockLoadLastReportedAt = jest.fn()
const mockPersistLastReportedAt = jest.fn()
jest.mock('./last-report', () => ({
	loadLastReportedAt: (...args: unknown[]) => mockLoadLastReportedAt(...args),
	persistLastReportedAt: (...args: unknown[]) => mockPersistLastReportedAt(...args),
}))

jest.mock('./language', () => ({ loadStoredLanguage: jest.fn().mockResolvedValue('fr') }))
const mockI18n = { t: (key: string) => key, language: 'fr' }
jest.mock('@faufil/i18n', () => ({ createI18nInstance: () => mockI18n }))

// The Journal device-event reporter and the field-debug logger reach the real SDK module
// (no native side under Jest): stubbed, this suite is about what headlessTask decides.
const mockReportDeviceEvent = jest.fn()
jest.mock('./device-event', () => ({
	reportDeviceEvent: (...args: unknown[]) => mockReportDeviceEvent(...args),
}))
jest.mock('./location/debug-log', () => ({
	fieldDebugLog: jest.fn(),
	fieldDebugLogReading: jest.fn(),
}))

import type { HeadlessEvent } from 'react-native-background-geolocation'

import { headlessTask } from './headless-task'
import { __resetMissionContextRefreshForTests } from './mission-context-refresh'

const fakeReading = {
	lat: 45.75,
	lon: 4.85,
	accuracy: 10,
	heading: null,
	speed: null,
	batteryLevel: null,
	capturedAt: new Date('2026-07-30T12:00:00Z'),
}

const fakeLocation = { coords: {} } as never
const fakeProfile = {
	id: 'production',
	label: 'Production',
	apiUrl: 'https://api.faufil.app',
	requestOrigin: 'https://faufil.app',
}
const fakeTrpcClient = {
	position: { report: { mutate: jest.fn() } },
	field: { missionContext: { query: jest.fn() } },
}

function locationEvent(overrides: Partial<HeadlessEvent> = {}): HeadlessEvent {
	return { name: 'location', params: fakeLocation, ...overrides }
}

beforeEach(() => {
	jest.clearAllMocks()
	__resetMissionContextRefreshForTests()
	mockLoadActiveOperationId.mockResolvedValue('op-1')
	mockLoadCachedToken.mockResolvedValue(undefined)
	mockGetAuthToken.mockReturnValue('token-abc')
	mockLoadStoredSelection.mockResolvedValue({ profileId: 'production', offgridAddress: '' })
	mockResolveProfile.mockReturnValue(fakeProfile)
	mockCreateFieldTrpcClient.mockReturnValue(fakeTrpcClient)
	mockToReading.mockReturnValue(fakeReading)
	mockAcceptedCount.mockReturnValue(0)
	mockLoadMissionContext.mockResolvedValue(null)
	mockLoadLastReportedAt.mockResolvedValue(null)
	// `clearAllMocks` resets calls, NOT implementations — so the deliberate rejection in
	// "never throws when the mission notification cannot be rendered" leaks into every
	// test declared after it. Re-armed here so test order stays irrelevant.
	mockEnsureMissionNotificationChannel.mockResolvedValue(undefined)
	mockReportDeviceEvent.mockResolvedValue(undefined)
	fakeTrpcClient.field.missionContext.query.mockResolvedValue({
		assetStatus: { label: 'Actif', code: 'active' },
		destination: null,
	})
})

// La tâche ne remonte plus de position : le service HTTP natif s'en
// charge, sans JavaScript. Il ne lui reste que la notification de mission, que notifee
// rend et qui n'a pas d'équivalent natif. Les assertions ci-dessous portent donc sur la
// notification là où elles portaient sur l'envoi.
describe('headlessTask', () => {
	it('ignores events that are neither location nor heartbeat nor http', async () => {
		await headlessTask({ name: 'providerchange', params: {} })

		expect(mockRenderTrackingNotifications).not.toHaveBeenCalled()
	})

	// The process was killed and the OS restarted JS headlessly just to deliver
	// this event: no Operation lookup, no token, no trpc round-trip, and above all no
	// notification refresh — this branch's entire job is the mark, verified against the
	// vendor's own Android native dispatch (HeadlessTask.java, EventName.HTTP).
	describe("the 'http' headless event", () => {
		it('persists the mark on a real acceptance', async () => {
			mockAcceptedCount.mockReturnValue(2)

			await headlessTask({
				name: 'http',
				params: { success: true, status: 200, responseText: '{"accepted":2}' },
			})

			expect(mockAcceptedCount).toHaveBeenCalledWith('{"accepted":2}')
			expect(mockPersistLastReportedAt).toHaveBeenCalledTimes(1)
			expect(mockPersistLastReportedAt.mock.calls[0]?.[0]).toBeInstanceOf(Date)
			// The one branch whose entire job is the mark — nothing else runs.
			expect(mockRenderTrackingNotifications).not.toHaveBeenCalled()
			expect(mockLoadActiveOperationId).not.toHaveBeenCalled()
		})

		it('stays silent on a 2xx that accepted nothing — the Pause case', async () => {
			mockAcceptedCount.mockReturnValue(0)

			await headlessTask({
				name: 'http',
				params: { success: true, status: 200, responseText: '{"accepted":0}' },
			})

			expect(mockPersistLastReportedAt).not.toHaveBeenCalled()
		})

		it('stays silent on an HTTP failure', async () => {
			await headlessTask({
				name: 'http',
				params: { success: false, status: 401, responseText: 'UNAUTHORIZED' },
			})

			expect(mockAcceptedCount).not.toHaveBeenCalled()
			expect(mockPersistLastReportedAt).not.toHaveBeenCalled()
		})
	})

	it('does nothing if no Operation is currently being tracked', async () => {
		mockLoadActiveOperationId.mockResolvedValue(null)

		await headlessTask(locationEvent())

		expect(mockRenderTrackingNotifications).not.toHaveBeenCalled()
	})

	it('does nothing if no session token is cached', async () => {
		mockGetAuthToken.mockReturnValue(null)

		await headlessTask(locationEvent())

		expect(mockRenderTrackingNotifications).not.toHaveBeenCalled()
	})

	it('builds a client for the persisted server profile to refresh the notification', async () => {
		await headlessTask(locationEvent())

		expect(mockLoadCachedToken).toHaveBeenCalled()
		expect(mockResolveProfile).toHaveBeenCalledWith({ profileId: 'production', offgridAddress: '' })
		expect(mockCreateFieldTrpcClient).toHaveBeenCalledWith(fakeProfile)
		expect(mockToReading).toHaveBeenCalledWith(fakeLocation)
	})

	it("reads the location out of a heartbeat event's nested payload", async () => {
		const heartbeatLocation = { coords: { special: true } } as never
		await headlessTask({
			name: 'heartbeat',
			params: { location: heartbeatLocation },
		})

		expect(mockToReading).toHaveBeenCalledWith(heartbeatLocation)
		expect(mockRenderTrackingNotifications).toHaveBeenCalled()
	})

	// The background half of the persistent mission/status notification.
	it('refreshes the mission context from the server and updates the notification', async () => {
		await headlessTask(locationEvent())

		expect(mockEnsureMissionNotificationChannel).toHaveBeenCalled()
		expect(fakeTrpcClient.field.missionContext.query).toHaveBeenCalledWith({ operationId: 'op-1' })
		expect(mockPersistMissionContext).toHaveBeenCalledWith({
			assetStatus: { label: 'Actif', code: 'active' },
			destination: null,
		})
		// The pure builder ran on the fresh fix — a status-only view targeting Me.
		expect(mockRenderTrackingNotifications).toHaveBeenCalledWith(
			expect.objectContaining({ variant: 'status-only', target: 'Me' }),
			...['op-1', expect.any(Function), 'fr'],
		)
	})

	it("renders the 'none' variant (teardown) when the caller no longer holds an Assignment", async () => {
		fakeTrpcClient.field.missionContext.query.mockResolvedValue({
			assetStatus: null,
			destination: null,
		})

		await headlessTask(locationEvent())

		// The builder yields `none`; the render cancels on it, uniformly.
		expect(mockRenderTrackingNotifications).toHaveBeenCalledWith(
			expect.objectContaining({ variant: 'none' }),
			...['op-1', expect.any(Function), 'fr'],
		)
	})

	// La marque « dernière transmission » est LUE ici, jamais écrite. Cette tâche
	// ignore si le service natif a livré quoi que ce soit ; l'écrire reviendrait à
	// deviner, et un 2xx ne veut plus dire « position retenue ». Seul
	// `onReportAccepted` (côté provider) sait, et c'est lui qui avance la marque.
	it('reads the last-transmitted mark for the notification, and never writes it', async () => {
		mockLoadLastReportedAt.mockResolvedValue(new Date('2026-08-14T09:00:00Z'))

		await headlessTask(locationEvent())

		expect(mockLoadLastReportedAt).toHaveBeenCalledWith('op-1') // Tracked Operation only
		expect(mockPersistLastReportedAt).not.toHaveBeenCalled()
	})

	// Une Pause ne change plus rien ICI : l'émission est coupée dans la
	// config native, et la notification doit rester à jour pendant la Pause (c'est même
	// ce qui montre à l'équipage qu'il est en Pause).
	it('keeps refreshing the notification while the Moyen is paused', async () => {
		mockLoadMissionContext.mockResolvedValue({
			assetStatus: { label: null, code: 'unavailable' },
			destination: null,
		})

		await headlessTask(locationEvent())

		expect(mockRenderTrackingNotifications).toHaveBeenCalled()
		expect(mockPersistLastReportedAt).not.toHaveBeenCalled()
	})

	it('never throws when the mission notification cannot be rendered', async () => {
		mockEnsureMissionNotificationChannel.mockRejectedValue(new Error('no native module'))

		await expect(headlessTask(locationEvent())).resolves.toBeUndefined()
	})

	// The Journal heartbeat line, for when the OS has killed the app entirely — twin of
	// the provider's own `onHeartbeat` reporter.
	describe('device event reporting', () => {
		it('reports a heartbeat event to the Journal, with the fix it carried', async () => {
			await headlessTask({ name: 'heartbeat', params: { location: fakeLocation } })

			expect(mockReportDeviceEvent).toHaveBeenCalledWith('FIELD_DEVICE_HEARTBEAT', fakeReading)
		})

		// The bug this guards: the first pass emitted FIELD_DEVICE_HEARTBEAT for BOTH
		// event names. `location` fires per `DISTANCE_FILTER_METERS` — every few seconds
		// while moving — so the Journal would have gained a mislabelled "battement" row
		// per GPS fix, drowning the operator-facing feed it exists for.
		it('reports nothing for a location event, which is not a heartbeat', async () => {
			await headlessTask(locationEvent())

			expect(mockReportDeviceEvent).not.toHaveBeenCalled()
			// The notification refresh, this task's actual job, still runs.
			expect(mockRenderTrackingNotifications).toHaveBeenCalled()
		})

		// The notification is the one thing here that genuinely needs JS.
		// A network call that the OS has frozen must not be able to starve it, so the
		// report is fired without awaiting.
		it('refreshes the notification even when the report never settles', async () => {
			mockReportDeviceEvent.mockReturnValue(new Promise(() => {}))

			await headlessTask({ name: 'heartbeat', params: { location: fakeLocation } })

			expect(mockRenderTrackingNotifications).toHaveBeenCalled()
		})
	})
})
