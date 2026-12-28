// Separate test file from transistorsoft-provider.test.ts: it needs field debug logging
// turned on, and `ensureReady()`/`readyPromise` are memoized once per module lifetime —
// sharing a file with the default-disabled suite would let whichever test runs first
// freeze `ready()`'s config for the rest. Jest's per-file module registry keeps this isolated.
const mockLoggerInfo = jest.fn()
const mockGetLog = jest.fn()
const mockReady = jest.fn()

let capturedOnLocationSuccess: ((location: unknown) => void) | null = null
let capturedOnHeartbeat: ((event: unknown) => void) | null = null

jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		DesiredAccuracy: { High: 0 },
		// Real enum values from @transistorsoft/background-geolocation-types.
		LocationFilterPolicy: { PassThrough: 0, Adjust: 1, Conservative: 2 },
		LogLevel: { Verbose: 5 },
		logger: {
			// Real value (@transistorsoft/background-geolocation-types); the vendored .d.ts lies.
			ORDER_DESC: -1,
			info: (...args: unknown[]) => mockLoggerInfo(...args),
			getLog: (...args: unknown[]) => mockGetLog(...args),
		},
		ready: (...args: unknown[]) => mockReady(...args),
		onLocation: (success: (location: unknown) => void) => {
			capturedOnLocationSuccess = success
			return { remove: jest.fn() }
		},
		onHeartbeat: (callback: (event: unknown) => void) => {
			capturedOnHeartbeat = callback
			return { remove: jest.fn() }
		},
		onMotionChange: jest.fn(() => ({ remove: jest.fn() })),
		onConnectivityChange: jest.fn(() => ({ remove: jest.fn() })),
		onHttp: jest.fn(() => ({ remove: jest.fn() })),
		start: jest.fn(),
		stop: jest.fn(),
		// `start()` reads the live enabled state before asking the native side
		// to start, instead of trusting `ready()`'s memoized value.
		getState: jest.fn().mockResolvedValue({ enabled: false, isMoving: false }),
		requestPermission: jest.fn(),
		getCurrentPosition: jest.fn(),
	},
}))

// Le provider amorce sa config de sync HTTP depuis le stockage persisté avant
// `ready()` ; ces trois modules sont mockés pour un amorçage déterministe ici.
jest.mock('../active-operation', () => ({
	loadActiveOperationId: jest.fn().mockResolvedValue(null),
}))
jest.mock('../auth-client', () => ({
	loadCachedToken: jest.fn().mockResolvedValue(undefined),
	getAuthToken: () => null,
}))
jest.mock('../server-profile', () => ({
	loadStoredSelection: jest.fn().mockResolvedValue({ profileId: 'production', offgridAddress: '' }),
	resolveProfile: () => ({ apiUrl: 'https://api.navis.test' }),
}))

// `ensureReady` s'abonne à `onHttp` et lit le contexte de mission (état de Pause) ;
// mockés ici pour que ces suites restent centrées sur ce qu'elles testent.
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

import { setFieldDebugLoggingEnabled } from '../field-debug'
import { NATIVE_LOG_MAX_ENTRIES } from '../native-log-tail'
import { transistorsoftProvider } from './transistorsoft-provider'

beforeEach(() => {
	jest.clearAllMocks()
	mockReady.mockResolvedValue({ enabled: true })
	mockGetLog.mockResolvedValue('2026-07-29 18:00:00.000 INFO [BackgroundGeolocation] ready')
	setFieldDebugLoggingEnabled(true)
})

afterEach(() => {
	transistorsoftProvider.stop()
})

it('requests verbose native logging and logs each onLocation/onHeartbeat receipt when field debug logging is enabled', async () => {
	const onLocationSpy = jest.fn()
	transistorsoftProvider.start(onLocationSpy)
	// Flushes ensureReady()'s .then() chain (config seeding, ready(), the license-summary
	// getFieldDebugLog() await, start()'s own .then()) in one macrotask turn, rather than a
	// hand-counted run of microtasks that broke every time a hop was added.
	await new Promise((resolve) => setTimeout(resolve, 0))

	expect(mockReady).toHaveBeenCalledWith(
		expect.objectContaining({ logger: { logLevel: 5, logMaxDays: 1 } }),
	)
	// /FIELD-5 — the startup license-status read (crash-looped the device) is bounded too.
	expect(mockGetLog).toHaveBeenCalledWith({ order: -1, limit: NATIVE_LOG_MAX_ENTRIES })
	const readyLogMessage = mockLoggerInfo.mock.calls
		.map((call) => call[0] as string)
		.find((message) => message.includes('BackgroundGeolocation prêt'))
	expect(readyLogMessage).toContain('aucun échec')

	capturedOnLocationSuccess?.({
		coords: { latitude: 45.75, longitude: 4.85, accuracy: 12, heading: 90, speed: 1.5 },
		battery: { level: 0.5 },
		timestamp: 1_700_000_000_000,
	})
	expect(onLocationSpy).toHaveBeenCalledTimes(1)
	expect(mockLoggerInfo).toHaveBeenCalledWith(expect.stringContaining('source=location'))

	capturedOnHeartbeat?.({
		location: {
			coords: { latitude: 45.76, longitude: 4.86, accuracy: 15, heading: null, speed: null },
			battery: { level: 0.5 },
			timestamp: 1_700_000_100_000,
		},
	})
	expect(onLocationSpy).toHaveBeenCalledTimes(2)
	expect(mockLoggerInfo).toHaveBeenCalledWith(expect.stringContaining('source=heartbeat'))
})
