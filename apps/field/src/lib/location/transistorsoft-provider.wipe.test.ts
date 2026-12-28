// `wipeResidualData()`. Own file for the same reason every
// other split suite of this provider gives: isolation from the module-level `readyPromise`
// singleton the other suites' `ensureReady()` calls memoize. This one deliberately does
// NOT call `ensureReady()` first (see the method's own comment) so nothing here needs it.

const mockDestroyLocations = jest.fn()
const mockDestroyLog = jest.fn()

jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		DesiredAccuracy: { High: 0 },
		AuthorizationStatus: { Always: 3, WhenInUse: 2, Denied: 0 },
		LocationFilterPolicy: { PassThrough: 0, Adjust: 1, Conservative: 2 },
		destroyLocations: (...args: unknown[]) => mockDestroyLocations(...args),
		logger: { destroyLog: (...args: unknown[]) => mockDestroyLog(...args) },
		ready: jest.fn().mockResolvedValue({ enabled: false }),
		setConfig: jest.fn(),
		onHttp: jest.fn(() => ({ remove: jest.fn() })),
		getState: jest.fn(),
		start: jest.fn(),
		stop: jest.fn(),
		onLocation: jest.fn(() => ({ remove: jest.fn() })),
		onHeartbeat: jest.fn(() => ({ remove: jest.fn() })),
		onMotionChange: jest.fn(() => ({ remove: jest.fn() })),
		onConnectivityChange: jest.fn(() => ({ remove: jest.fn() })),
		requestPermission: jest.fn(),
		getCurrentPosition: jest.fn(),
	},
}))

jest.mock('../device-event', () => ({ reportDeviceEvent: jest.fn() }))
jest.mock('../liaison-store', () => ({
	recordRequestSucceeded: jest.fn(),
	recordRequestFailed: jest.fn(),
}))
jest.mock('../mission-context', () => ({ loadMissionContext: jest.fn().mockResolvedValue(null) }))
// See transistorsoft-provider.test.ts's own comment on this same mock.
jest.mock('../last-report', () => ({ persistLastReportedAt: jest.fn() }))

import { transistorsoftProvider } from './transistorsoft-provider'

beforeEach(() => {
	jest.clearAllMocks()
	mockDestroyLocations.mockResolvedValue(undefined)
	mockDestroyLog.mockResolvedValue(undefined)
})

describe('transistorsoftProvider.wipeResidualData', () => {
	it('destroys the SDK’s own SQLite location table', async () => {
		await transistorsoftProvider.wipeResidualData()

		expect(mockDestroyLocations).toHaveBeenCalled()
	})

	it('destroys the native log alongside the locations — it also carries positions and context', async () => {
		await transistorsoftProvider.wipeResidualData()

		expect(mockDestroyLog).toHaveBeenCalled()
	})

	it('destroys the log even when destroying locations fails — one native call must not block the other', async () => {
		mockDestroyLocations.mockRejectedValue(new Error('native error'))
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

		await transistorsoftProvider.wipeResidualData()

		expect(mockDestroyLog).toHaveBeenCalled()
		warn.mockRestore()
	})

	it('propagates nothing — the wipe orchestrator (wipe-local-data.ts) is what decides how failures are handled', async () => {
		mockDestroyLocations.mockRejectedValue(new Error('native error'))
		mockDestroyLog.mockRejectedValue(new Error('native error'))
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

		await expect(transistorsoftProvider.wipeResidualData()).resolves.toBeUndefined()
		warn.mockRestore()
	})
})
