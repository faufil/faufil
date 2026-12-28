// resumeAcquisition()'s own native start() failure path, in its own file rather
// than appended to transistorsoft-provider.lifecycle.test.ts: that suite's module-level
// state (readiness promise, attach generation) is only reset per file, and keeping this
// test separate is what keeps that suite under the file-size ratchet.
const mockReady = jest.fn()
const mockGetState = jest.fn()
const mockStart = jest.fn()

jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		DesiredAccuracy: { High: 0 },
		AuthorizationStatus: { Always: 3, WhenInUse: 2, Denied: 0 },
		LocationFilterPolicy: { PassThrough: 0, Adjust: 1, Conservative: 2 },
		ready: (...args: unknown[]) => mockReady(...args),
		getState: (...args: unknown[]) => mockGetState(...args),
		start: (...args: unknown[]) => mockStart(...args),
		stop: jest.fn(),
		onLocation: jest.fn(() => ({ remove: jest.fn() })),
		onHeartbeat: jest.fn(() => ({ remove: jest.fn() })),
		onMotionChange: jest.fn(() => ({ remove: jest.fn() })),
		onConnectivityChange: jest.fn(() => ({ remove: jest.fn() })),
		onHttp: jest.fn(() => ({ remove: jest.fn() })),
		requestPermission: jest.fn(),
		getCurrentPosition: jest.fn(),
	},
}))

const mockReportDeviceEvent = jest.fn()
jest.mock('../device-event', () => ({
	reportDeviceEvent: (...args: unknown[]) => mockReportDeviceEvent(...args),
}))

// Le provider amorce sa config de sync HTTP depuis le stockage persisté avant
// d'appeler `ready()`. Mockés pour que cet amorçage résolve de façon déterministe ici.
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
jest.mock('../field-debug', () => ({ isFieldDebugLoggingEnabled: () => false }))
// `ensureReady` s'abonne à `onHttp` et lit le contexte de mission pour connaître
// l'état de Pause au démarrage. Mockés ici pour que cette suite reste centrée sur ce
// qu'elle teste.
jest.mock('../liaison-store', () => ({
	recordRequestSucceeded: jest.fn(),
	recordRequestFailed: jest.fn(),
}))
jest.mock('../mission-context', () => ({
	loadMissionContext: jest.fn().mockResolvedValue(null),
}))
jest.mock('../last-report', () => ({ persistLastReportedAt: jest.fn() }))

import { transistorsoftProvider } from './transistorsoft-provider'

beforeEach(() => {
	jest.clearAllMocks()
	mockReady.mockResolvedValue({ enabled: false })
	mockGetState.mockResolvedValue({ enabled: false, isMoving: false })
	mockStart.mockResolvedValue({ enabled: true, isMoving: false })
})

// A real device trace showed a SECOND unhandled rejection ("Error:
// Permission denied") alongside requestPermission()'s own: the native `start()`
// call this method makes rejects the same way when asked to run without the
// permission it needs, and this method is called fire-and-forget
// (`void resumeAcquisition()` in usePositionTracking.ts) with no `.catch()` of its own.
it('does not reject (and allows a later retry) when the native start() call fails', async () => {
	const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
	mockGetState.mockResolvedValue({ enabled: false, isMoving: false })
	mockStart.mockRejectedValueOnce(new Error('Permission denied'))

	await expect(transistorsoftProvider.resumeAcquisition()).resolves.toBeUndefined()
	expect(warnSpy).toHaveBeenCalledWith(
		'[transistorsoftProvider] resumeAcquisition error',
		expect.any(Error),
	)

	mockStart.mockResolvedValueOnce({ enabled: true, isMoving: false })
	await transistorsoftProvider.resumeAcquisition()
	expect(mockStart).toHaveBeenCalledTimes(2)

	warnSpy.mockRestore()
})
