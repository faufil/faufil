// The Journal device-event wiring: which SDK callback maps to which
// `FieldDeviceEventCode`, and what telemetry rides along.
//
// Its own file for the reason every other provider suite is: the module keeps a memoized
// `readyPromise` and an attach generation that Jest only resets per file.
const mockReady = jest.fn()
const mockGetState = jest.fn()

let capturedOnHeartbeat: ((event: unknown) => void) | null = null
let capturedOnMotionChange: ((event: unknown) => void) | null = null
let capturedOnConnectivityChange: ((event: unknown) => void) | null = null

// The `remove()` handed out by the motion/connectivity subscriptions specifically — what
// proves `detachSubscriptions` tears down the two new ones as well as the original pair.
let mockMotionRemove = jest.fn()
let mockConnectivityRemove = jest.fn()

jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		DesiredAccuracy: { High: 0 },
		AuthorizationStatus: { Always: 3, WhenInUse: 2, Denied: 0 },
		LocationFilterPolicy: { PassThrough: 0, Adjust: 1, Conservative: 2 },
		ready: (...args: unknown[]) => mockReady(...args),
		getState: (...args: unknown[]) => mockGetState(...args),
		start: jest.fn(),
		stop: jest.fn(),
		onLocation: jest.fn(() => ({ remove: jest.fn() })),
		onHeartbeat: (callback: (event: unknown) => void) => {
			capturedOnHeartbeat = callback
			return { remove: jest.fn() }
		},
		onMotionChange: (callback: (event: unknown) => void) => {
			capturedOnMotionChange = callback
			return { remove: mockMotionRemove }
		},
		onConnectivityChange: (callback: (event: unknown) => void) => {
			capturedOnConnectivityChange = callback
			return { remove: mockConnectivityRemove }
		},
		onHttp: jest.fn(() => ({ remove: jest.fn() })),
		requestPermission: jest.fn(),
		getCurrentPosition: jest.fn(),
	},
}))

jest.mock('../field-debug', () => ({ isFieldDebugLoggingEnabled: () => false }))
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
jest.mock('../liaison-store', () => ({
	recordRequestSucceeded: jest.fn(),
	recordRequestFailed: jest.fn(),
}))
jest.mock('../mission-context', () => ({
	loadMissionContext: jest.fn().mockResolvedValue(null),
}))
// See transistorsoft-provider.test.ts's own comment on this same mock.
jest.mock('../last-report', () => ({ persistLastReportedAt: jest.fn() }))

const mockReportDeviceEvent = jest.fn()
jest.mock('../device-event', () => ({
	reportDeviceEvent: (...args: unknown[]) => mockReportDeviceEvent(...args),
}))

import { transistorsoftProvider } from './transistorsoft-provider'

// `start()` attaches inside `ensureReady().then(...)`; one macrotask drains the chain
// regardless of how many hops it grows (same rationale as the lifecycle suite).
async function settle() {
	await new Promise((resolve) => setTimeout(resolve, 0))
}

function locationFixture(overrides: Record<string, unknown> = {}) {
	return {
		coords: { latitude: 45.75, longitude: 4.85, accuracy: 12, heading: -1, speed: -1 },
		battery: { level: 0.42 },
		timestamp: 1_700_000_000_000,
		...overrides,
	}
}

beforeEach(async () => {
	jest.clearAllMocks()
	mockMotionRemove = jest.fn()
	mockConnectivityRemove = jest.fn()
	mockReady.mockResolvedValue({ enabled: false })
	mockGetState.mockResolvedValue({ enabled: true, isMoving: false })
	transistorsoftProvider.start(jest.fn())
	await settle()
})

afterEach(() => {
	transistorsoftProvider.stop()
})

describe('device events reported to the Journal', () => {
	it('reports a heartbeat with the fix it carried, so the entry is not just "still alive"', () => {
		capturedOnHeartbeat?.({ location: locationFixture() })

		expect(mockReportDeviceEvent).toHaveBeenCalledTimes(1)
		const [code, reading] = mockReportDeviceEvent.mock.calls[0]
		expect(code).toBe('FIELD_DEVICE_HEARTBEAT')
		expect(reading).toMatchObject({ lat: 45.75, lon: 4.85, accuracy: 12 })
	})

	// The SDK reports 0.0–1.0; `sdkBatteryLevelPercent` maps it to a percentage. A 0%
	// device is the single most useful heartbeat there is, and a truthiness test on the
	// mapped value (the first implementation's `|| undefined`) drops exactly that one.
	it('keeps a 0% battery reading rather than treating it as absent', () => {
		capturedOnHeartbeat?.({ location: locationFixture({ battery: { level: 0 } }) })

		expect(mockReportDeviceEvent.mock.calls[0][1]).toMatchObject({ batteryLevel: 0 })
	})

	it.each([
		[true, 'FIELD_MOTION_STARTED'],
		[false, 'FIELD_MOTION_STOPPED'],
	])('maps a motionChange with isMoving=%s to %s', (isMoving, expected) => {
		capturedOnMotionChange?.({ isMoving, location: locationFixture() })

		expect(mockReportDeviceEvent).toHaveBeenCalledWith(expected, expect.objectContaining({}))
	})

	it('carries the motionChange fix, which is what explains a gap in the trace', () => {
		capturedOnMotionChange?.({ isMoving: false, location: locationFixture() })

		expect(mockReportDeviceEvent.mock.calls[0][1]).toMatchObject({ lat: 45.75, lon: 4.85 })
	})

	it.each([
		[true, 'FIELD_CONNECTIVITY_RESTORED'],
		[false, 'FIELD_CONNECTIVITY_LOST'],
	])('maps a connectivityChange with connected=%s to %s', (connected, expected) => {
		capturedOnConnectivityChange?.({ connected })

		// No telemetry argument at all: a connectivity transition says nothing about where
		// the device is, and the SDK's own event carries no fix to pass on.
		expect(mockReportDeviceEvent.mock.calls[0]).toEqual([expected])
	})

	// Without this, a remount would leave the previous motion/connectivity subscriptions
	// live alongside the new ones and report every transition twice — the duplicate-send
	// failure mode seen in production, already fixed for the original two subscriptions
	// and which these two would have quietly reintroduced.
	it('removes the motion and connectivity subscriptions on detach', () => {
		// `beforeEach` already started; the detach is what this asserts on.
		transistorsoftProvider.stop()

		expect(mockMotionRemove).toHaveBeenCalled()
		expect(mockConnectivityRemove).toHaveBeenCalled()
	})
})
