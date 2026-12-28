// Apart from headless-task.test.ts to keep that file within its size: same mocks.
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
// `acceptedCount` is the same "did the server actually retain this batch" reader
// the provider's own `onHttp` listener uses; the `http` headless event reuses it verbatim
// rather than re-deriving the rule, so it's mocked here too instead of exercised for real.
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

// Screens closed, tracking on, one fix a second: the task used to send one
// `field.missionContext` per fix, none waiting for the previous one.
describe('headlessTask, pacing of the mission-context request', () => {
	const start = new Date('2026-12-23T10:00:00Z').getTime()
	const destination = {
		poiName: 'PMA',
		initialDistanceMeters: 1000,
		lat: 45.76,
		lon: 4.85,
	}
	let now = start

	beforeEach(() => {
		now = start
		jest.spyOn(Date, 'now').mockImplementation(() => now)
	})

	afterEach(() => {
		jest.restoreAllMocks()
	})

	// One fix a second, each carrying a fix a little closer to the destination.
	function fixAt(second: number) {
		now = start + second * 1000
		mockToReading.mockReturnValueOnce({ ...fakeReading, lat: 45.75 + second * 0.0001 })
		return headlessTask(locationEvent())
	}

	function distances(): Array<number | null> {
		return mockRenderTrackingNotifications.mock.calls.map(
			(call) => (call[0] as { distanceMeters: number | null }).distanceMeters,
		)
	}

	it('sends a single request for 36 fixes in 36 seconds when the server never answers', async () => {
		mockLoadMissionContext.mockResolvedValue({
			operationName: 'Exercice',
			assetStatus: null,
			destination,
		})
		fakeTrpcClient.field.missionContext.query.mockReturnValue(new Promise(() => {}))

		void fixAt(0)
		for (let second = 1; second < 36; second++) await fixAt(second)

		expect(fakeTrpcClient.field.missionContext.query).toHaveBeenCalledTimes(1)
		// Every fix after the first still moved the notification, without waiting.
		expect(mockRenderTrackingNotifications).toHaveBeenCalledTimes(35)
	})

	it('sends a single request for 36 fixes in 36 seconds, and the distance follows each fix', async () => {
		mockLoadMissionContext.mockResolvedValue({
			operationName: 'Exercice',
			assetStatus: null,
			destination,
		})
		fakeTrpcClient.field.missionContext.query.mockResolvedValue({
			operationName: 'Exercice',
			assetStatus: null,
			destination,
		})

		for (let second = 0; second < 36; second++) await fixAt(second)

		expect(fakeTrpcClient.field.missionContext.query).toHaveBeenCalledTimes(1)
		const shown = distances()
		expect(shown).toHaveLength(36)
		for (let i = 1; i < shown.length; i++) {
			expect(shown[i]).toBeLessThan(shown[i - 1] as number)
		}
	})

	it('asks again on the first fix a minute later, even after a failed request', async () => {
		fakeTrpcClient.field.missionContext.query.mockRejectedValueOnce(new Error('timeout'))

		await fixAt(0)
		await fixAt(59)
		expect(fakeTrpcClient.field.missionContext.query).toHaveBeenCalledTimes(1)

		await fixAt(60)
		expect(fakeTrpcClient.field.missionContext.query).toHaveBeenCalledTimes(2)
	})

	it('shows a destination set from the PC on the first request after a minute', async () => {
		mockLoadMissionContext.mockResolvedValue({
			operationName: 'Exercice',
			assetStatus: null,
			destination: null,
		})
		fakeTrpcClient.field.missionContext.query
			.mockResolvedValueOnce({ operationName: 'Exercice', assetStatus: null, destination: null })
			.mockResolvedValueOnce({ operationName: 'Exercice', assetStatus: null, destination })

		await fixAt(0)
		await fixAt(30)
		expect(distances().at(-1)).toBeNull()

		await fixAt(61)
		expect(mockPersistMissionContext).toHaveBeenLastCalledWith(
			expect.objectContaining({ destination }),
		)
		expect(distances().at(-1)).toEqual(expect.any(Number))
	})

	it('draws the newest fix when the request answers after later fixes arrived', async () => {
		mockLoadMissionContext.mockResolvedValue({
			operationName: 'Exercice',
			assetStatus: null,
			destination,
		})
		let answer: (value: unknown) => void = () => {}
		fakeTrpcClient.field.missionContext.query.mockReturnValue(
			new Promise((resolve) => {
				answer = resolve
			}),
		)

		const waiting = fixAt(0)
		await fixAt(1)
		await fixAt(2)
		const afterLatest = distances().at(-1)
		answer({ operationName: 'Exercice', assetStatus: null, destination })
		await waiting

		expect(distances().at(-1)).toBe(afterLatest)
	})

	it('still records the last send time on an http event while a request is pending', async () => {
		fakeTrpcClient.field.missionContext.query.mockReturnValue(new Promise(() => {}))
		mockAcceptedCount.mockReturnValue(1)

		void fixAt(0)
		await headlessTask({
			name: 'http',
			params: { success: true, status: 200, responseText: '{"accepted":1}' },
		})

		expect(mockPersistLastReportedAt).toHaveBeenCalledTimes(1)
	})
})
