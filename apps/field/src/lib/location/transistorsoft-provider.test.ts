const mockGetCurrentPosition = jest.fn()
const mockReady = jest.fn().mockResolvedValue({ enabled: true })

jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		DesiredAccuracy: { High: 0 },
		AuthorizationStatus: { Always: 3, WhenInUse: 2, Denied: 0 },
		// Real enum values from @transistorsoft/background-geolocation-types.
		LocationFilterPolicy: { PassThrough: 0, Adjust: 1, Conservative: 2 },
		// The native log is on by default now, so `ready()` is handed a
		// logger config on every launch and this member is reached in the default path.
		LogLevel: { Verbose: 5 },
		logger: { info: jest.fn(), getLog: jest.fn().mockResolvedValue('') },
		ready: (...args: unknown[]) => mockReady(...args),
		getCurrentPosition: (...args: unknown[]) => mockGetCurrentPosition(...args),
		requestPermission: jest.fn(),
		getProviderState: jest.fn(),
		onLocation: jest.fn(),
		onHeartbeat: jest.fn(),
		onMotionChange: jest.fn(() => ({ remove: jest.fn() })),
		onConnectivityChange: jest.fn(() => ({ remove: jest.fn() })),
		onHttp: jest.fn(() => ({ remove: jest.fn() })),
		start: jest.fn(),
		stop: jest.fn(),
	},
}))

jest.mock('../device-event', () => ({ reportDeviceEvent: jest.fn() }))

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
// That same `onHttp` subscription now also persists the "last transmitted" mark;
// mocked so this suite doesn't reach the real AsyncStorage-backed last-report.ts.
jest.mock('../last-report', () => ({ persistLastReportedAt: jest.fn() }))

import BackgroundGeolocation from 'react-native-background-geolocation'
import { transistorsoftProvider } from './transistorsoft-provider'

describe('transistorsoftProvider.getCurrentLocation', () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockReady.mockResolvedValue({ enabled: true })
	})

	it('resolves with a LocationReading mapped from the SDK location, after readiness', async () => {
		mockGetCurrentPosition.mockResolvedValue({
			coords: { latitude: 45.75, longitude: 4.85, accuracy: 12, heading: 90, speed: 1.5 },
			battery: { level: 0.73, is_charging: false },
			timestamp: 1_700_000_000_000,
		})

		const reading = await transistorsoftProvider.getCurrentLocation()

		expect(mockReady).toHaveBeenCalled()
		// Asserted here rather than in a dedicated test: `readyPromise` is
		// a module-level singleton (see the source's own comment), so
		// `BackgroundGeolocation.ready()` only actually fires once across this
		// whole file — this is the one point where its real call args exist.
		expect(mockReady).toHaveBeenCalledWith(
			expect.objectContaining({
				geolocation: expect.objectContaining({
					distanceFilter: 5,
					disableElasticity: true,
					filter: {
						useKalman: true,
						policy: 2, // LocationFilterPolicy.Conservative
						trackingAccuracyThreshold: 50,
					},
				}),
				app: expect.objectContaining({
					// Left at 60, not the ticket's 30s target — see the source comment
					// for why (the "impossible below 60s on Android" claim couldn't be
					// confirmed against the live-resolved type declarations).
					heartbeatInterval: 60,
				}),
			}),
		)
		expect(reading).toEqual({
			lat: 45.75,
			lon: 4.85,
			accuracy: 12,
			heading: 90,
			speed: 1.5,
			batteryLevel: 73,
			capturedAt: new Date(1_700_000_000_000),
		})
	})

	it('maps an unavailable battery reading (-1, iOS with monitoring disabled) to null', async () => {
		mockGetCurrentPosition.mockResolvedValue({
			coords: { latitude: 45.75, longitude: 4.85, accuracy: 12, heading: 90, speed: 1.5 },
			battery: { level: -1, is_charging: false },
			timestamp: 1_700_000_000_000,
		})

		const reading = await transistorsoftProvider.getCurrentLocation()

		expect(reading.batteryLevel).toBeNull()
	})

	it('rejects (does not resolve with a placeholder) when the SDK call fails', async () => {
		const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
		const sdkError = new Error('timeout')
		mockGetCurrentPosition.mockRejectedValue(sdkError)

		await expect(transistorsoftProvider.getCurrentLocation()).rejects.toBe(sdkError)
		expect(warnSpy).toHaveBeenCalledWith(
			'[transistorsoftProvider] getCurrentPosition error',
			sdkError,
		)
		warnSpy.mockRestore()
	})
})

// The passive read the foreground-return re-check calls
// instead of re-prompting via `requestPermission()`.
describe('transistorsoftProvider.getPermissionState', () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it('resolves "granted" for Always, exactly like requestPermission does', async () => {
		;(BackgroundGeolocation.getProviderState as jest.Mock).mockResolvedValue({
			status: BackgroundGeolocation.AuthorizationStatus.Always,
		})

		await expect(transistorsoftProvider.getPermissionState()).resolves.toBe('granted')
	})

	it('resolves "granted" for WhenInUse', async () => {
		;(BackgroundGeolocation.getProviderState as jest.Mock).mockResolvedValue({
			status: BackgroundGeolocation.AuthorizationStatus.WhenInUse,
		})

		await expect(transistorsoftProvider.getPermissionState()).resolves.toBe('granted')
	})

	it('resolves "denied" for Denied, and never calls requestPermission (no OS prompt)', async () => {
		;(BackgroundGeolocation.getProviderState as jest.Mock).mockResolvedValue({
			status: BackgroundGeolocation.AuthorizationStatus.Denied,
		})

		await expect(transistorsoftProvider.getPermissionState()).resolves.toBe('denied')
		expect(BackgroundGeolocation.requestPermission).not.toHaveBeenCalled()
	})
})
