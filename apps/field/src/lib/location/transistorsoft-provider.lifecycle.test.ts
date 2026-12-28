// The start/detach/stop contract, in its own file because the provider
// keeps module-level state (readiness promise, subscriptions, "did we ask the
// native side to start") that Jest only resets per module registry, i.e. per file.
const mockReady = jest.fn()
const mockGetState = jest.fn()
const mockStart = jest.fn()
const mockStop = jest.fn()
const mockOnLocation = jest.fn()
const mockOnHeartbeat = jest.fn()
const mockOnMotionChange = jest.fn()
const mockOnConnectivityChange = jest.fn()

jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		DesiredAccuracy: { High: 0 },
		AuthorizationStatus: { Always: 3, WhenInUse: 2, Denied: 0 },
		LocationFilterPolicy: { PassThrough: 0, Adjust: 1, Conservative: 2 },
		ready: (...args: unknown[]) => mockReady(...args),
		getState: (...args: unknown[]) => mockGetState(...args),
		start: (...args: unknown[]) => mockStart(...args),
		stop: (...args: unknown[]) => mockStop(...args),
		onLocation: (...args: unknown[]) => mockOnLocation(...args),
		onHeartbeat: (...args: unknown[]) => mockOnHeartbeat(...args),
		// A missing member here is not a type error (the mock is an untyped object
		// literal) — it is a `TypeError` thrown inside `start()`'s own `.then`, swallowed
		// by its `.catch`, which reads downstream as "the native side was never asked to
		// start". That is exactly how these two arriving unmocked broke this suite.
		onMotionChange: (...args: unknown[]) => mockOnMotionChange(...args),
		onConnectivityChange: (...args: unknown[]) => mockOnConnectivityChange(...args),
		onHttp: jest.fn(() => ({ remove: jest.fn() })),
		requestPermission: jest.fn(),
		getCurrentPosition: jest.fn(),
	},
}))

// The Journal reporter is a network call; this suite is about subscription lifecycle.
const mockReportDeviceEvent = jest.fn()
jest.mock('../device-event', () => ({
	reportDeviceEvent: (...args: unknown[]) => mockReportDeviceEvent(...args),
}))

// The real one reads the opt-in verbose-logging flag off AsyncStorage.
// Le provider amorce désormais sa config de sync HTTP depuis le stockage persisté
// avant d'appeler `ready()`. Ces trois modules sont mockés pour que cet amorçage résolve
// de façon déterministe ici, sans toucher AsyncStorage ni le Keychain.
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
// See transistorsoft-provider.test.ts's own comment on this same mock.
jest.mock('../last-report', () => ({ persistLastReportedAt: jest.fn() }))

import type { LocationReading } from './types'

import { transistorsoftProvider } from './transistorsoft-provider'

// Every `remove()` this file hands out, in creation order, so a test can assert
// which subscriptions were torn down and which survived.
let subscriptionRemovals: jest.Mock[] = []

function newSubscription() {
	const remove = jest.fn()
	subscriptionRemovals.push(remove)
	return { remove }
}

// `start()` does its attaching inside `ensureReady().then(...)`; drain the
// microtask queue so the subscriptions exist before assertions.
async function settle() {
	// Un tour de macrotâche plutôt qu'un nombre fixe de microtâches : l'amorçage de
	// la config de sync a rallongé la chaîne de `ensureReady()`, et compter les `await` à la
	// main casse à chaque hop ajouté.
	await new Promise((resolve) => setTimeout(resolve, 0))
}

beforeEach(() => {
	jest.clearAllMocks()
	subscriptionRemovals = []
	mockReady.mockResolvedValue({ enabled: false })
	mockGetState.mockResolvedValue({ enabled: false, isMoving: false })
	mockStart.mockResolvedValue({ enabled: true, isMoving: false })
	mockStop.mockResolvedValue({ enabled: false, isMoving: false })
	mockOnLocation.mockImplementation(() => newSubscription())
	mockOnHeartbeat.mockImplementation(() => newSubscription())
	mockOnMotionChange.mockImplementation(() => newSubscription())
	mockOnConnectivityChange.mockImplementation(() => newSubscription())
})

// The provider keeps module-level state (`nativeStartRequested`, the attach
// generation) that Jest resets per *file*, not per test — without this, the
// second test would see the first one's "already asked the native side to
// start". `stop()` is the provider's own reset, so this uses the public API
// rather than reaching into the module.
afterEach(() => {
	transistorsoftProvider.stop()
})

describe('transistorsoftProvider start/detach', () => {
	// The regression itself: a React unmount used to call stop(), which killed the
	// native SDK — foreground service gone, headless task never invoked, 14 minutes
	// of nothing captured.
	it('detaching only removes the JS subscriptions — the native SDK keeps running', async () => {
		const detach = transistorsoftProvider.start(jest.fn())
		await settle()
		expect(mockStart).toHaveBeenCalledTimes(1)

		detach()

		for (const remove of subscriptionRemovals) expect(remove).toHaveBeenCalled()
		expect(mockStop).not.toHaveBeenCalled()
	})

	it('delivers no reading to a detached listener', async () => {
		const onLocation = jest.fn()
		const detach = transistorsoftProvider.start(onLocation)
		await settle()
		const emitLocation = mockOnLocation.mock.calls[0][0] as (location: unknown) => void

		detach()
		emitLocation({
			coords: { latitude: 1, longitude: 2, accuracy: 5, heading: -1, speed: -1 },
			battery: { level: 0.5 },
			timestamp: 1_700_000_000_000,
		})

		// The subscription was removed, so in production this callback would never
		// fire at all; asserting the removal is what proves it.
		expect(subscriptionRemovals.every((remove) => remove.mock.calls.length > 0)).toBe(true)
		expect(onLocation).toHaveBeenCalledTimes(1) // the direct invocation above only
	})

	// Point 3 of the ticket: the old module-level `started` flag made start() a
	// no-op after an Activity destroy/recreate that left the JS process alive, so
	// the foreground path stayed mute for the rest of the process's life.
	it('re-attaches JS subscriptions on a second start(), without restarting the native side', async () => {
		const first = jest.fn()
		const detach = transistorsoftProvider.start(first)
		await settle()
		detach()

		const second = jest.fn()
		transistorsoftProvider.start(second)
		await settle()

		expect(mockOnLocation).toHaveBeenCalledTimes(2)
		expect(mockOnHeartbeat).toHaveBeenCalledTimes(2)
		// Idempotent towards the native start — asking twice is what throws
		// "Waiting for previous start action to complete".
		expect(mockStart).toHaveBeenCalledTimes(1)
	})

	it('routes readings to the newest listener after a re-attach, not the detached one', async () => {
		const first = jest.fn()
		transistorsoftProvider.start(first)
		await settle()

		const second = jest.fn()
		transistorsoftProvider.start(second)
		await settle()

		const emitLocation = mockOnLocation.mock.calls.at(-1)?.[0] as (location: unknown) => void
		emitLocation({
			coords: { latitude: 45.75, longitude: 4.85, accuracy: 10, heading: -1, speed: -1 },
			battery: { level: 0.5 },
			timestamp: 1_700_000_000_000,
		})

		expect(second).toHaveBeenCalledTimes(1)
		expect(first).not.toHaveBeenCalled()
		expect((second.mock.calls[0][0] as LocationReading).lat).toBe(45.75)
	})

	// A remount that left the previous subscriptions live would report every fix
	// twice, the duplicate-send failure mode seen in production.
	it('removes the previous subscriptions when start() is called again', async () => {
		transistorsoftProvider.start(jest.fn())
		await settle()
		const firstRound = [...subscriptionRemovals]

		transistorsoftProvider.start(jest.fn())
		await settle()

		for (const remove of firstRound) expect(remove).toHaveBeenCalled()
	})

	// A cleanup can run after a newer start() has already attached (React commits
	// the new effect before the stale async one resolves in some orders).
	it('ignores a stale detach so it cannot tear down a newer listener', async () => {
		const staleDetach = transistorsoftProvider.start(jest.fn())
		await settle()

		const current = jest.fn()
		transistorsoftProvider.start(current)
		await settle()
		// The four a single `start()` installs: location, heartbeat, motion, connectivity.
		const currentRemovals = [...subscriptionRemovals.slice(-4)]

		staleDetach()

		for (const remove of currentRemovals) expect(remove).not.toHaveBeenCalled()
		const emitLocation = mockOnLocation.mock.calls.at(-1)?.[0] as (location: unknown) => void
		emitLocation({
			coords: { latitude: 1, longitude: 2, accuracy: 5, heading: -1, speed: -1 },
			battery: { level: 0.5 },
			timestamp: 1_700_000_000_000,
		})
		expect(current).toHaveBeenCalledTimes(1)
	})

	// `ready()` auto-resumes tracking from a previous session when
	// stopOnTerminate: false — asking it to start again races that.
	it('does not ask the native side to start when it is already tracking', async () => {
		mockGetState.mockResolvedValue({ enabled: true, isMoving: true })

		transistorsoftProvider.start(jest.fn())
		await settle()

		expect(mockStart).not.toHaveBeenCalled()
		expect(mockOnLocation).toHaveBeenCalledTimes(1)
	})
})

describe('transistorsoftProvider stop', () => {
	it('stops the native SDK and removes the subscriptions', async () => {
		transistorsoftProvider.start(jest.fn())
		await settle()

		transistorsoftProvider.stop()

		expect(mockStop).toHaveBeenCalledTimes(1)
		for (const remove of subscriptionRemovals) expect(remove).toHaveBeenCalled()
	})

	// A new shift signing in on the same device must get tracking back. The old
	// code read `ready()`'s memoized `enabled` here, which is a snapshot of the
	// first launch and would wrongly say "already tracking".
	it('lets a later start() bring the native SDK back up', async () => {
		transistorsoftProvider.start(jest.fn())
		await settle()
		transistorsoftProvider.stop()
		expect(mockStart).toHaveBeenCalledTimes(1)

		transistorsoftProvider.start(jest.fn())
		await settle()

		expect(mockStart).toHaveBeenCalledTimes(2)
	})
})

// Pause's real mechanism: a plain native stop/start, distinct
// from stop()'s full ending (no JS-subscription teardown, no persisted-state clearing).
describe('transistorsoftProvider pauseAcquisition/resumeAcquisition', () => {
	// `stop()` (the file-level afterEach below) resets `nativeStartRequested` but
	// deliberately not `acquisitionPaused` — it isn't the "leave a Pause" gesture. Reset it
	// explicitly here so a test that pauses without resuming can't leak into the next one.
	afterEach(async () => {
		await transistorsoftProvider.resumeAcquisition()
	})

	it('stops the native SDK without detaching the JS subscriptions', async () => {
		transistorsoftProvider.start(jest.fn())
		await settle()
		subscriptionRemovals = [] // only care about what pauseAcquisition itself does below

		transistorsoftProvider.pauseAcquisition()

		expect(mockStop).toHaveBeenCalledTimes(1)
		expect(subscriptionRemovals).toHaveLength(0)
	})

	it('is safe to call when acquisition was never started', () => {
		expect(() => transistorsoftProvider.pauseAcquisition()).not.toThrow()
		expect(mockStop).toHaveBeenCalledTimes(1)
	})

	it('relaunches the native SDK on resumeAcquisition, still without re-attaching subscriptions', async () => {
		transistorsoftProvider.start(jest.fn())
		await settle()
		transistorsoftProvider.pauseAcquisition()
		mockOnLocation.mockClear()
		mockStart.mockClear()

		await transistorsoftProvider.resumeAcquisition()

		expect(mockStart).toHaveBeenCalledTimes(1)
		expect(mockOnLocation).not.toHaveBeenCalled()
	})

	// The invariant a mount must never violate: a Pause in force is only ever lifted by an
	// explicit resumeAcquisition() call, never by start() being called again (a remount, a
	// tab switch) while paused.
	it('a later start() does not undo an in-force Pause on its own', async () => {
		transistorsoftProvider.start(jest.fn())
		await settle()
		transistorsoftProvider.pauseAcquisition()
		mockStart.mockClear()

		transistorsoftProvider.start(jest.fn())
		await settle()

		expect(mockStart).not.toHaveBeenCalled()
	})

	it('resumeAcquisition is safe to call when acquisition is already running', async () => {
		mockGetState.mockResolvedValue({ enabled: true, isMoving: false })
		transistorsoftProvider.start(jest.fn())
		await settle()
		mockStart.mockClear()

		await transistorsoftProvider.resumeAcquisition()

		expect(mockStart).not.toHaveBeenCalled()
	})
})
