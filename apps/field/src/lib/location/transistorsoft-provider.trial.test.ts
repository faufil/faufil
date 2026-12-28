// In a trial Operation, iOS shows its location mark in the status bar; elsewhere the
// SDK config does not change. Each test loads a fresh copy of the provider
// (`jest.isolateModules`): readiness is module state, and the cold start needs a process
// that has never called `ready()`.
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
jest.mock('../solo-outing-store', () => ({ loadSoloOuting: jest.fn().mockResolvedValue(null) }))
const mockLoadTrialGuard = jest.fn()
jest.mock('../trial-guard-store', () => ({
	...jest.requireActual('../trial-guard-store'),
	loadTrialGuard: (operationId: string) => mockLoadTrialGuard(operationId),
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

function readyGeolocation(): Record<string, unknown> {
	return (mockReady.mock.calls[0][0] as { geolocation: Record<string, unknown> }).geolocation
}

const TRIAL = { trial: true, sharesPosition: true, notificationsGatePassed: true }
const originalOS = Platform.OS

beforeEach(() => {
	jest.clearAllMocks()
	Platform.OS = 'ios'
	mockLoadActiveOperationId.mockResolvedValue('op-1')
	mockLoadTrialGuard.mockResolvedValue(null)
	mockReady.mockResolvedValue({ enabled: true, isMoving: false })
	mockReset.mockResolvedValue({})
	mockGetState.mockResolvedValue({ enabled: true, isMoving: false })
	mockStart.mockResolvedValue({ enabled: true })
	mockStop.mockResolvedValue({ enabled: false })
})

afterEach(() => {
	Platform.OS = originalOS
})

describe('repère de localisation iPhone à l’essai', () => {
	it('hors essai, pas de repère', async () => {
		loadProvider().start(jest.fn())
		await settle()
		expect(readyGeolocation()).not.toHaveProperty('showsBackgroundLocationIndicator')
	})

	it('à l’essai, le repère est actif dès le démarrage à froid, sans réseau', async () => {
		mockLoadTrialGuard.mockResolvedValue(TRIAL)
		loadProvider().start(jest.fn())
		await settle()
		expect(mockLoadTrialGuard).toHaveBeenCalledWith('op-1')
		expect(readyGeolocation()).toMatchObject({ showsBackgroundLocationIndicator: true })
	})

	it('un Observateur à l’essai n’a pas de repère au démarrage à froid', async () => {
		mockLoadTrialGuard.mockResolvedValue({ ...TRIAL, sharesPosition: false })
		loadProvider().start(jest.fn())
		await settle()
		expect(readyGeolocation()).not.toHaveProperty('showsBackgroundLocationIndicator')
	})

	it('hors essai, le SDK n’est pas démarré pour le repère', async () => {
		await loadProvider().setTrialIndicator(false)
		expect(mockReady).not.toHaveBeenCalled()
		expect(mockReset).not.toHaveBeenCalled()
	})

	it('sur Android, la config ne change pas', async () => {
		Platform.OS = 'android'
		mockLoadTrialGuard.mockResolvedValue(TRIAL)
		loadProvider().start(jest.fn())
		await settle()
		expect(readyGeolocation()).not.toHaveProperty('showsBackgroundLocationIndicator')
	})

	it('changer pour une Opération qui n’est pas un essai retire le repère', async () => {
		const provider = loadProvider()
		await provider.setTrialIndicator(true)
		expect(mockReset.mock.calls[0][0].geolocation).toMatchObject({
			showsBackgroundLocationIndicator: true,
		})

		await provider.setTrialIndicator(false)
		expect(mockReset).toHaveBeenCalledTimes(2)
		expect(mockReset.mock.calls[1][0].geolocation).not.toHaveProperty(
			'showsBackgroundLocationIndicator',
		)
	})

	it('une valeur inchangée ne réapplique pas la config', async () => {
		const provider = loadProvider()
		await provider.setTrialIndicator(false)
		expect(mockReset).not.toHaveBeenCalled()
	})

	it('quitter l’Opération retire le repère', async () => {
		const provider = loadProvider()
		await provider.setTrialIndicator(true)
		provider.stop()
		await settle()
		expect(mockReset).toHaveBeenCalledTimes(2)
		expect(mockReset.mock.calls[1][0].geolocation).not.toHaveProperty(
			'showsBackgroundLocationIndicator',
		)
	})
})
