// A Sortie en solo keeps the SDK awake; outside one, the SDK runs with the
// exact config it had before. Each test loads a fresh copy of the provider
// (`jest.isolateModules`), because readiness and the awake bit are module state and the
// cold-start case needs a process that has never called `ready()`.
import { Platform } from 'react-native'

import type { LocationProvider } from './types'

const mockReady = jest.fn()
const mockReset = jest.fn()
const mockGetState = jest.fn()
const mockStart = jest.fn()
const mockStop = jest.fn()
const mockChangePace = jest.fn()
const mockGetCurrentPosition = jest.fn()
const mockSetConfig = jest.fn()

jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		DesiredAccuracy: { High: 0 },
		AuthorizationStatus: { Always: 3, WhenInUse: 2, Denied: 0 },
		LocationFilterPolicy: { PassThrough: 0, Adjust: 1, Conservative: 2 },
		ready: (...args: unknown[]) => mockReady(...args),
		reset: (...args: unknown[]) => mockReset(...args),
		setConfig: (...args: unknown[]) => mockSetConfig(...args),
		getState: (...args: unknown[]) => mockGetState(...args),
		start: (...args: unknown[]) => mockStart(...args),
		stop: (...args: unknown[]) => mockStop(...args),
		changePace: (...args: unknown[]) => mockChangePace(...args),
		getCurrentPosition: (...args: unknown[]) => mockGetCurrentPosition(...args),
		onHttp: jest.fn(() => ({ remove: jest.fn() })),
		onLocation: jest.fn(() => ({ remove: jest.fn() })),
		onHeartbeat: jest.fn(() => ({ remove: jest.fn() })),
		onMotionChange: jest.fn(() => ({ remove: jest.fn() })),
		onConnectivityChange: jest.fn(() => ({ remove: jest.fn() })),
	},
}))

const mockLoadActiveOperationId = jest.fn()
jest.mock('../active-operation', () => ({
	loadActiveOperationId: () => mockLoadActiveOperationId(),
}))
const mockLoadSoloOuting = jest.fn()
jest.mock('../solo-outing-store', () => ({
	loadSoloOuting: (operationId: string) => mockLoadSoloOuting(operationId),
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
jest.mock('../last-report', () => ({ persistLastReportedAt: jest.fn() }))
jest.mock('../device-event', () => ({ reportDeviceEvent: jest.fn() }))

const RUNNING_OUTING = {
	id: 'outing-1',
	plannedEndAt: '2026-12-23T20:00:00.000Z',
	checkInIntervalMinutes: 60,
	graceMinutes: 5,
	nextCheckInDueAt: '2026-12-23T19:00:00.000Z',
	noNetworkUntil: null,
	lastCheckInAt: null,
}

function loadProvider(): LocationProvider {
	let provider: LocationProvider | undefined
	jest.isolateModules(() => {
		provider = (require('./transistorsoft-provider') as typeof import('./transistorsoft-provider'))
			.transistorsoftProvider
	})
	if (!provider) throw new Error('provider not loaded')
	return provider
}

async function settle() {
	await new Promise((resolve) => setTimeout(resolve, 0))
}

// What `ready()` received, without the `reset` flag `reset()` itself implies.
function readyConfig() {
	const { reset: _reset, ...config } = mockReady.mock.calls[0][0] as Record<string, unknown>
	return config
}

const originalOS = Platform.OS

beforeEach(() => {
	jest.clearAllMocks()
	Platform.OS = 'android'
	mockLoadActiveOperationId.mockResolvedValue('op-1')
	mockLoadSoloOuting.mockResolvedValue(null)
	mockReady.mockResolvedValue({ enabled: true, isMoving: false })
	mockReset.mockResolvedValue({})
	mockSetConfig.mockResolvedValue({})
	mockGetState.mockResolvedValue({ enabled: true, isMoving: false })
	mockStart.mockResolvedValue({ enabled: true })
	mockStop.mockResolvedValue({ enabled: false })
	mockChangePace.mockResolvedValue({})
	mockGetCurrentPosition.mockResolvedValue({})
})

afterEach(() => {
	Platform.OS = originalOS
	jest.useRealTimers()
})

describe('Sortie en solo, suivi éveillé', () => {
	it('hors Sortie, la config du SDK est celle d’avant', async () => {
		const provider = loadProvider()
		provider.start(jest.fn())
		await settle()

		const config = readyConfig() as {
			geolocation: Record<string, unknown>
			activity?: unknown
		}
		expect(config.geolocation.distanceFilter).toBe(5)
		expect(config.geolocation).not.toHaveProperty('disableStopDetection')
		expect(config.geolocation).not.toHaveProperty('locationUpdateInterval')
		expect(config.geolocation).not.toHaveProperty('pausesLocationUpdatesAutomatically')
		expect(config).not.toHaveProperty('activity')
		expect(mockChangePace).not.toHaveBeenCalled()
	})

	it('Android : Sortie démarrée, le SDK reste éveillé et émet chaque minute', async () => {
		const provider = loadProvider()
		provider.start(jest.fn())
		await settle()

		await provider.setSoloOutingAwake(true)

		expect(mockReset).toHaveBeenCalledTimes(1)
		const config = mockReset.mock.calls[0][0]
		expect(config.geolocation).toMatchObject({
			disableStopDetection: true,
			distanceFilter: 0,
			locationUpdateInterval: 60_000,
			allowIdenticalLocations: true,
		})
		expect(config.activity).toEqual({ disableStopDetection: true })
		expect(mockChangePace).toHaveBeenCalledWith(true)
	})

	it('iOS : Sortie démarrée, iOS ne coupe plus la localisation et une position est demandée chaque minute', async () => {
		Platform.OS = 'ios'
		jest.useFakeTimers({ doNotFake: ['setImmediate', 'queueMicrotask', 'nextTick'] })
		const provider = loadProvider()
		provider.start(jest.fn())
		await jest.runOnlyPendingTimersAsync()

		await provider.setSoloOutingAwake(true)
		expect(mockReset.mock.calls[0][0].geolocation).toMatchObject({
			disableStopDetection: true,
			pausesLocationUpdatesAutomatically: false,
			distanceFilter: 5,
		})

		await jest.advanceTimersByTimeAsync(60_000)
		expect(mockGetCurrentPosition).toHaveBeenCalledTimes(1)

		await provider.setSoloOutingAwake(false)
		await jest.advanceTimersByTimeAsync(120_000)
		expect(mockGetCurrentPosition).toHaveBeenCalledTimes(1)
	})

	it('Sortie terminée : la config d’avant revient, avec la session en cours', async () => {
		const provider = loadProvider()
		provider.start(jest.fn())
		await settle()
		const before = readyConfig()

		await provider.setSoloOutingAwake(true)
		await provider.setSoloOutingAwake(false)

		expect(mockReset).toHaveBeenCalledTimes(2)
		expect(mockReset.mock.calls[1][0]).toEqual(before)
	})

	it('Sortie terminée : le jeton et l’Opération reçus en cours de route sont gardés', async () => {
		const provider = loadProvider()
		await provider.updateSyncConfig({
			url: 'https://api.navis.test/api/v1/position',
			token: 'live-token',
			operationId: 'op-2',
			paused: false,
		})

		await provider.setSoloOutingAwake(true)
		await provider.setSoloOutingAwake(false)

		const restored = mockReset.mock.calls[1][0]
		expect(restored.http.headers).toEqual({ Authorization: 'Bearer live-token' })
		expect(restored.persistence.extras).toEqual({ operationId: 'op-2' })
	})

	it('le même état deux fois ne réapplique rien', async () => {
		const provider = loadProvider()
		await provider.setSoloOutingAwake(false)
		await provider.setSoloOutingAwake(true)
		await provider.setSoloOutingAwake(true)

		expect(mockReset).toHaveBeenCalledTimes(1)
	})

	it('démarrage à froid pendant une Sortie : les réglages éveillés sont repris du stockage', async () => {
		mockLoadSoloOuting.mockResolvedValue(RUNNING_OUTING)
		const provider = loadProvider()
		provider.start(jest.fn())
		await settle()

		expect(mockLoadSoloOuting).toHaveBeenCalledWith('op-1')
		const config = readyConfig() as { geolocation: Record<string, unknown> }
		expect(config.geolocation.disableStopDetection).toBe(true)
		expect(mockChangePace).toHaveBeenCalledWith(true)
		// Already awake: the hook confirming it costs no second reset.
		await provider.setSoloOutingAwake(true)
		expect(mockReset).not.toHaveBeenCalled()
	})

	it('déconnexion pendant une Sortie : la session suivante repart des réglages habituels', async () => {
		const provider = loadProvider()
		provider.start(jest.fn())
		await settle()
		await provider.setSoloOutingAwake(true)

		provider.stop()
		await settle()

		expect(mockStop).toHaveBeenCalled()
		expect(mockReset).toHaveBeenCalledTimes(2)
		expect(mockReset.mock.calls[1][0]).toEqual(readyConfig())
	})

	it('en Pause, rien n’est capté : pas de reprise du mouvement, pas de position demandée', async () => {
		Platform.OS = 'ios'
		jest.useFakeTimers({ doNotFake: ['setImmediate', 'queueMicrotask', 'nextTick'] })
		const provider = loadProvider()
		provider.start(jest.fn())
		await jest.runOnlyPendingTimersAsync()

		provider.pauseAcquisition()
		mockGetState.mockResolvedValue({ enabled: false, isMoving: false })
		mockChangePace.mockClear()
		await provider.setSoloOutingAwake(true)
		await jest.advanceTimersByTimeAsync(180_000)

		expect(mockStop).toHaveBeenCalled()
		expect(mockChangePace).not.toHaveBeenCalled()
		expect(mockGetCurrentPosition).not.toHaveBeenCalled()

		// Back from the Pause, the Sortie keeps its settings and the SDK is put moving again.
		mockGetState.mockResolvedValueOnce({ enabled: false, isMoving: false })
		mockGetState.mockResolvedValue({ enabled: true, isMoving: false })
		await provider.resumeAcquisition()
		expect(mockStart).toHaveBeenCalled()
		expect(mockChangePace).toHaveBeenCalledWith(true)
		await jest.advanceTimersByTimeAsync(60_000)
		expect(mockGetCurrentPosition).toHaveBeenCalledTimes(1)
	})
})
