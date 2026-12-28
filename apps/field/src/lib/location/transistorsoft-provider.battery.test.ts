// The battery optimization surface, in its own file rather than appended to
// transistorsoft-provider.test.ts: that suite's `ready()` assertions depend on the
// module-level `readyPromise` singleton only ever resolving once per file, and nothing
// here touches readiness at all (the DeviceSettings API is independent of it).

const mockIsIgnoringBatteryOptimizations = jest.fn()
const mockShowIgnoreBatteryOptimizations = jest.fn()
const mockShow = jest.fn()

jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		DesiredAccuracy: { High: 0 },
		AuthorizationStatus: { Always: 3, WhenInUse: 2, Denied: 0 },
		LocationFilterPolicy: { PassThrough: 0, Adjust: 1, Conservative: 2 },
		LogLevel: { Verbose: 5 },
		logger: { info: jest.fn(), getLog: jest.fn().mockResolvedValue('') },
		ready: jest.fn().mockResolvedValue({ enabled: true }),
		getCurrentPosition: jest.fn(),
		requestPermission: jest.fn(),
		onLocation: jest.fn(),
		onHeartbeat: jest.fn(),
		onMotionChange: jest.fn(() => ({ remove: jest.fn() })),
		onConnectivityChange: jest.fn(() => ({ remove: jest.fn() })),
		onHttp: jest.fn(() => ({ remove: jest.fn() })),
		start: jest.fn(),
		stop: jest.fn(),
		deviceSettings: {
			isIgnoringBatteryOptimizations: () => mockIsIgnoringBatteryOptimizations(),
			showIgnoreBatteryOptimizations: () => mockShowIgnoreBatteryOptimizations(),
			show: (request: unknown) => mockShow(request),
		},
	},
}))

// `ensureReady` s'abonne à `onHttp` (journal de terrain + alimentation de la
// Liaison) et lit le contexte de mission pour connaître l'état de Pause au démarrage.
// Mockés ici pour que ces suites restent centrées sur ce qu'elles testent.
jest.mock('../liaison-store', () => ({
	recordRequestSucceeded: jest.fn(),
	recordRequestFailed: jest.fn(),
}))
jest.mock('../mission-context', () => ({
	loadMissionContext: jest.fn().mockResolvedValue(null),
}))
jest.mock('../device-event', () => ({ reportDeviceEvent: jest.fn() }))
// See transistorsoft-provider.test.ts's own comment on this same mock.
jest.mock('../last-report', () => ({ persistLastReportedAt: jest.fn() }))

import { Platform } from 'react-native'
import { transistorsoftProvider } from './transistorsoft-provider'

const batteryOptimization = transistorsoftProvider.batteryOptimization

function requestFixture(overrides: Record<string, unknown> = {}) {
	return {
		manufacturer: 'Google',
		model: 'Pixel 7',
		version: '15',
		seen: false,
		// The SDK's JS bridge leaves this as the raw `0` until the screen has actually
		// been shown; only then does it become a Date.
		lastSeenAt: 0,
		action: 'IGNORE_BATTERY_OPTIMIZATIONS',
		...overrides,
	}
}

beforeEach(() => {
	jest.clearAllMocks()
	Platform.OS = 'android'
	mockIsIgnoringBatteryOptimizations.mockResolvedValue(false)
	mockShowIgnoreBatteryOptimizations.mockResolvedValue(requestFixture())
	mockShow.mockResolvedValue(true)
})

describe('transistorsoftProvider.batteryOptimization.readStatus', () => {
	it('reports an un-exempted, never-shown Android device as available and offerable', async () => {
		const status = await batteryOptimization?.readStatus()

		expect(status).toEqual({ available: true, exempt: false, seen: false, lastSeenAt: null })
	})

	it('never redirects while merely reading the status', async () => {
		await batteryOptimization?.readStatus()

		// The whole "last resort, user-triggered" premise: opening this screen must not
		// send anyone to Android settings on its own.
		expect(mockShow).not.toHaveBeenCalled()
	})

	it("reports the SDK's persisted seen/lastSeenAt once the screen has been shown", async () => {
		const lastSeenAt = new Date('2026-08-12T10:00:00Z')
		mockShowIgnoreBatteryOptimizations.mockResolvedValue(requestFixture({ seen: true, lastSeenAt }))

		const status = await batteryOptimization?.readStatus()

		expect(status).toEqual({ available: true, exempt: false, seen: true, lastSeenAt })
	})

	it('reports the app as exempt once Android says so', async () => {
		mockIsIgnoringBatteryOptimizations.mockResolvedValue(true)

		const status = await batteryOptimization?.readStatus()

		expect(status?.exempt).toBe(true)
	})

	it('reports unavailable, without throwing, when the device has no such settings screen', async () => {
		// Per the vendor: a given manufacturer/model/OS version may not implement it, and
		// the promise rejects rather than resolving.
		mockShowIgnoreBatteryOptimizations.mockRejectedValue(new Error('Failed to find screen'))
		const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})

		const status = await batteryOptimization?.readStatus()

		expect(status).toEqual({ available: false, exempt: false, seen: false, lastSeenAt: null })
		warnSpy.mockRestore()
	})

	// The SDK's iOS implementation resolves isIgnoringBatteryOptimizations() to a
	// hard-coded false and rejects both settings calls — without the platform guard iOS
	// would look exactly like an un-exempted Android device.
	it('reports unavailable on iOS without calling the SDK at all', async () => {
		Platform.OS = 'ios'

		const status = await batteryOptimization?.readStatus()

		expect(status).toEqual({ available: false, exempt: false, seen: false, lastSeenAt: null })
		expect(mockIsIgnoringBatteryOptimizations).not.toHaveBeenCalled()
		expect(mockShowIgnoreBatteryOptimizations).not.toHaveBeenCalled()
	})
})

describe('transistorsoftProvider.batteryOptimization.openSettings', () => {
	it("redirects using the SDK's own request object", async () => {
		const request = requestFixture()
		mockShowIgnoreBatteryOptimizations.mockResolvedValue(request)

		await batteryOptimization?.openSettings()

		expect(mockShow).toHaveBeenCalledWith(request)
	})

	it('propagates a redirect failure to the caller rather than swallowing it', async () => {
		mockShow.mockRejectedValue(new Error('Failed to find screen'))

		await expect(batteryOptimization?.openSettings()).rejects.toThrow('Failed to find screen')
	})
})
