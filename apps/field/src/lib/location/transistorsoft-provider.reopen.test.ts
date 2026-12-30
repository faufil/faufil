// The screen destroyed while the process lives on (Android): the SDK's module drops its native
// listeners and only plugs them back in from a new `ready()`. Each test loads a fresh copy of
// the provider, because readiness is module state.
import { Platform } from 'react-native'

import type * as ProviderModule from './transistorsoft-provider'

const mockReady = jest.fn()
const mockGetState = jest.fn()
const mockStart = jest.fn()
const mockStop = jest.fn()
const mockChangePace = jest.fn()
const mockSetConfig = jest.fn()
const mockOnHttp = jest.fn()
const mockOnLocation = jest.fn()

jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		DesiredAccuracy: { High: 0 },
		AuthorizationStatus: { Always: 3, WhenInUse: 2, Denied: 0 },
		LocationFilterPolicy: { PassThrough: 0, Adjust: 1, Conservative: 2 },
		ready: (...args: unknown[]) => mockReady(...args),
		reset: jest.fn().mockResolvedValue({}),
		setConfig: (...args: unknown[]) => mockSetConfig(...args),
		getState: (...args: unknown[]) => mockGetState(...args),
		start: (...args: unknown[]) => mockStart(...args),
		stop: (...args: unknown[]) => mockStop(...args),
		changePace: (...args: unknown[]) => mockChangePace(...args),
		getCurrentPosition: jest.fn().mockResolvedValue({}),
		onHttp: (...args: unknown[]) => mockOnHttp(...args),
		onLocation: (...args: unknown[]) => mockOnLocation(...args),
		onHeartbeat: jest.fn(() => ({ remove: jest.fn() })),
		onMotionChange: jest.fn(() => ({ remove: jest.fn() })),
		onConnectivityChange: jest.fn(() => ({ remove: jest.fn() })),
	},
}))

const mockDiagnostic = jest.fn()
jest.mock('../diagnostic-log', () => ({
	logDiagnosticEvent: (...args: unknown[]) => mockDiagnostic(...args),
}))
jest.mock('../active-operation', () => ({
	loadActiveOperationId: jest.fn().mockResolvedValue('op-cold'),
}))
jest.mock('../solo-outing-store', () => ({ loadSoloOuting: jest.fn().mockResolvedValue(null) }))
jest.mock('../trial-guard-store', () => ({
	loadTrialGuard: jest.fn().mockResolvedValue(null),
	showsTrialIndicator: () => false,
}))
jest.mock('../auth-client', () => ({
	loadCachedToken: jest.fn().mockResolvedValue(undefined),
	getAuthToken: () => 'cold-token',
}))
jest.mock('../server-profile', () => ({
	loadStoredSelection: jest.fn().mockResolvedValue({ profileId: 'production', offgridAddress: '' }),
	resolveProfile: () => ({ apiUrl: 'https://api.navis.test' }),
}))
jest.mock('../field-debug', () => ({ isFieldDebugLoggingEnabled: () => false }))
jest.mock('../liaison-store', () => ({
	recordRequestSucceeded: jest.fn(),
	recordRequestFailed: jest.fn(),
}))
jest.mock('../mission-context', () => ({ loadMissionContext: jest.fn().mockResolvedValue(null) }))
const mockPersistLastReportedAt = jest.fn()
jest.mock('../last-report', () => ({
	persistLastReportedAt: (...args: unknown[]) => mockPersistLastReportedAt(...args),
}))
jest.mock('../device-event', () => ({ reportDeviceEvent: jest.fn() }))

function loadProvider(): typeof ProviderModule {
	let loaded: typeof ProviderModule | undefined
	jest.isolateModules(() => {
		loaded = require('./transistorsoft-provider') as typeof ProviderModule
	})
	if (!loaded) throw new Error('provider not loaded')
	return loaded
}

async function settle() {
	await new Promise((resolve) => setTimeout(resolve, 0))
}

type ReadyConfig = {
	http: { autoSync: boolean; url?: string; headers?: { Authorization: string } }
	persistence: { extras?: { operationId: string } }
	app?: { notification?: unknown }
}

function readyConfig(call: number): ReadyConfig {
	return mockReady.mock.calls[call][0] as ReadyConfig
}

// The root unmounts with the destroyed screen and mounts again with the new one; the tracking
// screen inside it calls `start()` again before the root's own mount effect runs.
async function reopenInterface({
	sdkInterfaceLifecycle,
	transistorsoftProvider,
}: typeof ProviderModule) {
	sdkInterfaceLifecycle.unmounted()
	transistorsoftProvider.start(jest.fn())
	sdkInterfaceLifecycle.mounted()
	await settle()
}

const originalOS = Platform.OS

beforeEach(() => {
	jest.clearAllMocks()
	Platform.OS = 'android'
	mockReady.mockResolvedValue({ enabled: true, isMoving: false })
	mockSetConfig.mockResolvedValue({})
	mockGetState.mockResolvedValue({ enabled: true, isMoving: false })
	mockStart.mockResolvedValue({ enabled: true })
	mockStop.mockResolvedValue({ enabled: false })
	mockChangePace.mockResolvedValue({})
	mockOnHttp.mockImplementation(() => ({ remove: jest.fn() }))
	mockOnLocation.mockImplementation(() => ({ remove: jest.fn() }))
})

afterAll(() => {
	Platform.OS = originalOS
})

test('a second interface after the screen was destroyed calls ready() once more', async () => {
	const provider = loadProvider()
	provider.sdkInterfaceLifecycle.mounted()
	provider.transistorsoftProvider.start(jest.fn())
	await settle()
	expect(mockReady).toHaveBeenCalledTimes(1)

	await reopenInterface(provider)

	expect(mockReady).toHaveBeenCalledTimes(2)
	expect(mockDiagnostic.mock.calls.map(([, message]) => message)).toEqual([
		'Suivi : ready() (démarrage)',
		'Suivi : ready() (interface recréée)',
	])
})

test('a plain re-render (start again, no unmount) does not call ready() again', async () => {
	const provider = loadProvider()
	provider.sdkInterfaceLifecycle.mounted()
	const detach = provider.transistorsoftProvider.start(jest.fn())
	await settle()
	detach()
	provider.transistorsoftProvider.start(jest.fn())
	provider.sdkInterfaceLifecycle.mounted()
	await settle()

	expect(mockReady).toHaveBeenCalledTimes(1)
})

test('the second ready() keeps the Pause, the Operation, the token and the Sortie en solo', async () => {
	const provider = loadProvider()
	const { transistorsoftProvider } = provider
	transistorsoftProvider.start(jest.fn())
	await settle()
	await transistorsoftProvider.updateSyncConfig({
		url: 'https://api.navis.test/api/v1/position',
		token: 'live-token',
		operationId: 'op-live',
		paused: true,
	})
	await transistorsoftProvider.setSoloOutingAwake(true)
	transistorsoftProvider.pauseAcquisition()
	mockStart.mockClear()
	mockGetState.mockResolvedValue({ enabled: false, isMoving: false })

	await reopenInterface(provider)

	const config = readyConfig(1)
	expect(config.http.autoSync).toBe(false)
	expect(config.http.headers?.Authorization).toBe('Bearer live-token')
	expect(config.persistence.extras?.operationId).toBe('op-live')
	// The awake overlay of a Sortie: no stop detection.
	expect(config).toMatchObject({ geolocation: { disableStopDetection: true } })
	// The reopen does not lift the Pause.
	expect(mockStart).not.toHaveBeenCalled()
})

test('the native HTTP listener is subscribed once, however many times ready() runs', async () => {
	const provider = loadProvider()
	provider.transistorsoftProvider.start(jest.fn())
	await settle()
	await reopenInterface(provider)
	await reopenInterface(provider)

	expect(mockReady).toHaveBeenCalledTimes(3)
	expect(mockOnHttp).toHaveBeenCalledTimes(1)
})

test('an acceptance after the reopen still writes « Dernier envoi »', async () => {
	const provider = loadProvider()
	provider.transistorsoftProvider.start(jest.fn())
	await settle()
	await reopenInterface(provider)

	const onHttp = mockOnHttp.mock.calls[0][0] as (event: unknown) => void
	onHttp({ success: true, status: 200, responseText: '{"accepted":2}' })

	expect(mockPersistLastReportedAt).toHaveBeenCalledTimes(1)
})

test('iOS keeps its listeners: an unmount and a mount call nothing', async () => {
	Platform.OS = 'ios'
	const provider = loadProvider()
	provider.transistorsoftProvider.start(jest.fn())
	await settle()
	await reopenInterface(provider)

	expect(mockReady).toHaveBeenCalledTimes(1)
})
