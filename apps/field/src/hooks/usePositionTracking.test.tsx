// Ce fichier a beaucoup maigri, et c'est le signe recherché : le hook
// n'envoie plus rien. Les suites « retry queue » et « field debug logging »
// ont disparu avec le code qu'elles couvraient (position-report.ts,
// position-report-queue.ts), pas parce qu'elles gênaient. Ce qu'elles protégeaient a été
// remplacé, pas abandonné :
//
//   - la file de retry est désormais la base SQLite native du SDK, dont la rétention est
//     testée dans transistorsoft-provider.sync.test.ts ;
//   - le journal des envois est produit par `onHttp` dans le provider, testé au même
//     endroit ;
//   - la remontée elle-même est couverte de bout en bout côté serveur
//     (apps/api/src/position-sync.integration.test.ts).
//
// Ce qui reste ici est ce que le hook fait encore : permission, état d'UI, et la config
// que le service natif ne peut pas se donner tout seul.

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import type { LocationReading } from '../lib/location/types'
import { usePositionTracking } from './usePositionTracking'

// `start()` returns a detach for the JS subscriptions only; wired to a spy so
// tests can assert the cleanup detaches rather than stops.
const mockDetach = jest.fn()
// `onReportAccepted` remplace l'ancien retour de `reportReadingWithRetry` : c'est
// le provider, et non le hook, qui sait si le serveur a retenu quelque chose.
const mockReportAcceptedUnsubscribe = jest.fn()
const mockLocationProvider = {
	requestPermission: jest.fn(),
	getPermissionState: jest.fn(),
	start: jest.fn(),
	stop: jest.fn(),
	getCurrentLocation: jest.fn(),
	updateSyncConfig: jest.fn().mockResolvedValue(undefined),
	onReportAccepted: jest.fn(),
	// The real Pause mechanism, alongside (not instead of)
	// `updateSyncConfig`'s own `paused` flag — see that effect's own comment.
	pauseAcquisition: jest.fn(),
	resumeAcquisition: jest.fn().mockResolvedValue(undefined),
}

jest.mock('../lib/location', () => ({
	locationProvider: {
		requestPermission: (...args: unknown[]) => mockLocationProvider.requestPermission(...args),
		getPermissionState: (...args: unknown[]) => mockLocationProvider.getPermissionState(...args),
		start: (...args: unknown[]) => mockLocationProvider.start(...args),
		stop: (...args: unknown[]) => mockLocationProvider.stop(...args),
		getCurrentLocation: (...args: unknown[]) => mockLocationProvider.getCurrentLocation(...args),
		updateSyncConfig: (...args: unknown[]) => mockLocationProvider.updateSyncConfig(...args),
		onReportAccepted: (...args: unknown[]) => mockLocationProvider.onReportAccepted(...args),
		pauseAcquisition: (...args: unknown[]) => mockLocationProvider.pauseAcquisition(...args),
		resumeAcquisition: (...args: unknown[]) => mockLocationProvider.resumeAcquisition(...args),
	},
}))

// Le hook pousse la config de sync native (URL, jeton, Opération, Pause) au
// provider. Les sources de ces valeurs sont des hooks React ; mockés ici parce que ce
// fichier teste la logique de suivi, pas la résolution de session ni le profil serveur.
jest.mock('./useFieldSession', () => ({
	useFieldSession: () => ({
		session: { session: { token: 'session-token' } },
		source: 'live',
		isPending: false,
	}),
}))
jest.mock('../lib/server-profile', () => ({
	useServerProfile: () => ({ profile: { apiUrl: 'https://api.navis.test' } }),
}))

// useAppStateActive drives the foreground auto-send. Mocked to a controllable
// value (default `false`) so a plain mount does not itself fetch a fix.
let mockAppActive = false
jest.mock('./useAppStateActive', () => ({
	useAppStateActive: () => mockAppActive,
}))

// persistActiveOperationId/Name are AsyncStorage-backed; mocked so this
// file's tracking assertions don't pull in real AsyncStorage. Exposed as named mocks
// (not inline `jest.fn()`s) so the persistence describe block below can assert on calls.
const mockPersistActiveOperationId = jest.fn().mockResolvedValue(undefined)
const mockPersistActiveOperationName = jest.fn().mockResolvedValue(undefined)
jest.mock('../lib/active-operation', () => ({
	persistActiveOperationId: (...args: unknown[]) => mockPersistActiveOperationId(...args),
	persistActiveOperationName: (...args: unknown[]) => mockPersistActiveOperationName(...args),
}))

function readingFixture(overrides: Partial<LocationReading> = {}): LocationReading {
	return {
		lat: 45.75,
		lon: 4.85,
		accuracy: 10,
		heading: null,
		speed: null,
		batteryLevel: null,
		capturedAt: new Date('2026-07-26T10:00:00Z'),
		...overrides,
	}
}

// The listener the hook handed to `onReportAccepted`, so a test can play the provider and
// announce that the server kept a batch.
function emitReportAccepted(at: Date) {
	const listener = mockLocationProvider.onReportAccepted.mock.calls.at(-1)?.[0] as (
		at: Date,
	) => void
	listener(at)
}

let hookResult: ReturnType<typeof usePositionTracking>

function Probe({
	operationId,
	isPaused = false,
}: { operationId: string | null; isPaused?: boolean }) {
	hookResult = usePositionTracking(operationId, isPaused)
	return null
}

async function renderProbe(operationId: string | null, isPaused = false) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } },
	})
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				QueryClientProvider,
				{ client: queryClient },
				createElement(Probe, { operationId, isPaused }),
			),
		)
	})
	await act(async () => {
		await Promise.resolve()
	})
	return { renderer, queryClient }
}

beforeEach(() => {
	jest.clearAllMocks()
	mockAppActive = false
	mockLocationProvider.requestPermission.mockResolvedValue('granted')
	mockLocationProvider.getPermissionState.mockResolvedValue('granted')
	mockLocationProvider.start.mockReturnValue(mockDetach)
	mockLocationProvider.updateSyncConfig.mockResolvedValue(undefined)
	mockLocationProvider.onReportAccepted.mockReturnValue(mockReportAcceptedUnsubscribe)
})

describe('usePositionTracking.sendNow', () => {
	it('fetches a fresh fix and surfaces it locally — the upload is the native side’s job', async () => {
		const fresh = readingFixture()
		mockLocationProvider.getCurrentLocation.mockResolvedValue(fresh)

		await renderProbe('op-1')
		expect(hookResult.lastReading).toBeNull()

		await act(async () => {
			hookResult.sendNow()
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(mockLocationProvider.getCurrentLocation).toHaveBeenCalledTimes(1)
		expect(hookResult.lastReading).toEqual(fresh)
	})

	it('leaves lastReading untouched and does not throw when getCurrentLocation rejects', async () => {
		const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
		mockLocationProvider.getCurrentLocation.mockRejectedValue(new Error('gps timeout'))

		await renderProbe('op-1')
		await act(async () => {
			hookResult.sendNow()
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(hookResult.lastReading).toBeNull()
		warnSpy.mockRestore()
	})

	// `isSending` ne couvre plus qu'une chose, et le dit. Le laisser prétendre
	// suivre un envoi qu'il ne voit plus aurait été un retour visuel mensonger.
	it('reports "fetching" only for the in-flight fix, not for an upload it cannot see', async () => {
		let resolveFix: (reading: LocationReading) => void = () => {}
		mockLocationProvider.getCurrentLocation.mockReturnValue(
			new Promise<LocationReading>((resolve) => {
				resolveFix = resolve
			}),
		)

		await renderProbe('op-1')
		expect(hookResult.isSending).toBe(false)

		await act(async () => {
			hookResult.sendNow()
			await Promise.resolve()
		})
		expect(hookResult.isSending).toBe(true)

		await act(async () => {
			resolveFix(readingFixture())
			await Promise.resolve()
			await Promise.resolve()
		})
		expect(hookResult.isSending).toBe(false)
	})
})

describe('usePositionTracking native sync config', () => {
	it('pushes url, token, operationId and the pause state to the provider', async () => {
		await renderProbe('op-1')

		expect(mockLocationProvider.updateSyncConfig).toHaveBeenCalledWith({
			url: 'https://api.navis.test/api/v1/position',
			token: 'session-token',
			operationId: 'op-1',
			paused: false,
		})
	})

	it('pushes nothing while there is no Assignment — nothing to attribute a position to', async () => {
		await renderProbe(null)

		expect(mockLocationProvider.updateSyncConfig).not.toHaveBeenCalled()
	})

	it('re-pushes when the Operation changes, so the native uploader follows a reassignment', async () => {
		const { renderer, queryClient } = await renderProbe('op-1')
		expect(mockLocationProvider.updateSyncConfig).toHaveBeenCalledTimes(1)

		await act(async () => {
			renderer.update(
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(Probe, { operationId: 'op-2', isPaused: false }),
				),
			)
			await Promise.resolve()
		})

		expect(mockLocationProvider.updateSyncConfig).toHaveBeenLastCalledWith(
			expect.objectContaining({ operationId: 'op-2' }),
		)
	})

	// La Pause coupe l'émetteur natif. Meilleur effort : la garantie qu'une
	// Pause n'enregistre ni ne diffuse rien est celle du serveur.
	it('pushes paused: true so the native uploader stops while the Moyen is unavailable', async () => {
		await renderProbe('op-1', true)

		expect(mockLocationProvider.updateSyncConfig).toHaveBeenCalledWith(
			expect.objectContaining({ paused: true }),
		)
	})
})

// Pause's real mechanism, alongside `updateSyncConfig`'s
// still-kept best-effort `autoSync` toggle above.
describe('usePositionTracking pauseAcquisition/resumeAcquisition', () => {
	it('pauses native acquisition when the Moyen starts paused', async () => {
		await renderProbe('op-1', true)

		expect(mockLocationProvider.pauseAcquisition).toHaveBeenCalledTimes(1)
		expect(mockLocationProvider.resumeAcquisition).not.toHaveBeenCalled()
	})

	it('resumes native acquisition when the Moyen is not paused', async () => {
		await renderProbe('op-1', false)

		expect(mockLocationProvider.resumeAcquisition).toHaveBeenCalledTimes(1)
		expect(mockLocationProvider.pauseAcquisition).not.toHaveBeenCalled()
	})

	it('reacts to a Pause set from elsewhere (a PC dispatch, another device) once isPaused catches up', async () => {
		const { renderer, queryClient } = await renderProbe('op-1', false)
		mockLocationProvider.pauseAcquisition.mockClear()

		await act(async () => {
			renderer.update(
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(Probe, { operationId: 'op-1', isPaused: true }),
				),
			)
			await Promise.resolve()
		})

		expect(mockLocationProvider.pauseAcquisition).toHaveBeenCalledTimes(1)
	})
})

// The immediate, offline-safe
// cut a status change fires directly, independent of the queued write reaching the server.
describe('usePositionTracking.cutEmissionNow', () => {
	it('pauses native acquisition immediately, without waiting on updateSyncConfig', async () => {
		await renderProbe('op-1')
		mockLocationProvider.pauseAcquisition.mockClear()

		act(() => {
			hookResult.cutEmissionNow()
		})

		expect(mockLocationProvider.pauseAcquisition).toHaveBeenCalledTimes(1)
	})

	it('does nothing without an Assignment or session — nothing to cut', async () => {
		await renderProbe(null)

		act(() => {
			hookResult.cutEmissionNow()
		})

		expect(mockLocationProvider.pauseAcquisition).not.toHaveBeenCalled()
	})
})

describe('usePositionTracking last-transmitted mark', () => {
	it('advances only when the provider reports a real acceptance', async () => {
		await renderProbe('op-1')
		expect(hookResult.lastReportedAt).toBeNull()

		const acceptedAt = new Date('2026-08-14T12:00:00Z')
		await act(async () => {
			emitReportAccepted(acceptedAt)
			await Promise.resolve()
		})

		expect(hookResult.lastReportedAt).toEqual(acceptedAt)
	})

	// Le hook ne filtre PAS lui-même les 2xx sans acceptation : c'est le provider qui lit
	// le corps de la réponse (transistorsoft-provider.sync.test.ts). Ce test fige la
	// frontière — le hook fait confiance au signal, donc ce signal doit rester honnête.
	it('subscribes to acceptances, and unsubscribes on unmount', async () => {
		const { renderer } = await renderProbe('op-1')
		expect(mockLocationProvider.onReportAccepted).toHaveBeenCalledTimes(1)

		await act(async () => {
			renderer.unmount()
		})

		expect(mockReportAcceptedUnsubscribe).toHaveBeenCalledTimes(1)
	})
})

describe('usePositionTracking foreground auto-send', () => {
	it('fetches a fresh fix on first mount when the app is already active', async () => {
		mockLocationProvider.getCurrentLocation.mockResolvedValue(readingFixture())
		mockAppActive = true

		await renderProbe('op-1')
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockLocationProvider.getCurrentLocation).toHaveBeenCalledTimes(1)
	})

	it('fetches a fresh fix when the app returns to the foreground', async () => {
		mockLocationProvider.getCurrentLocation.mockResolvedValue(readingFixture())

		mockAppActive = false
		const { renderer, queryClient } = await renderProbe('op-1')
		expect(mockLocationProvider.getCurrentLocation).not.toHaveBeenCalled()

		mockAppActive = true
		await act(async () => {
			renderer.update(
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(Probe, { operationId: 'op-1', isPaused: false }),
				),
			)
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockLocationProvider.getCurrentLocation).toHaveBeenCalledTimes(1)
	})

	it('does not spend a GPS fix on foreground while the Moyen is paused', async () => {
		mockLocationProvider.getCurrentLocation.mockResolvedValue(readingFixture())
		mockAppActive = true

		await renderProbe('op-1', true)
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockLocationProvider.getCurrentLocation).not.toHaveBeenCalled()
	})
})

// A user who denies (or has Location Services off), then
// fixes it in Settings, must recover on their own coming back — without restarting the
// app, and without the app re-prompting (which is explicitly ruled out).
describe('usePositionTracking passive permission re-check on foreground return', () => {
	it('does not re-check on first mount, even when the app is already active', async () => {
		mockLocationProvider.requestPermission.mockResolvedValue('denied')
		mockAppActive = true

		await renderProbe('op-1')

		expect(hookResult.permission).toBe('denied')
		expect(mockLocationProvider.getPermissionState).not.toHaveBeenCalled()
	})

	it('passively re-reads permission on a genuine foreground return, never re-prompting', async () => {
		mockLocationProvider.requestPermission.mockResolvedValue('denied')
		mockAppActive = false
		const { renderer, queryClient } = await renderProbe('op-1')
		expect(hookResult.permission).toBe('denied')

		mockLocationProvider.getPermissionState.mockResolvedValue('granted')
		mockAppActive = true
		await act(async () => {
			renderer.update(
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(Probe, { operationId: 'op-1', isPaused: false }),
				),
			)
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(hookResult.permission).toBe('granted')
		expect(mockLocationProvider.getPermissionState).toHaveBeenCalledTimes(1)
		// The whole point: fixing it in Settings never triggers a second OS dialog.
		expect(mockLocationProvider.requestPermission).toHaveBeenCalledTimes(1)
	})

	it('starts tracking once the passive re-check finds permission granted', async () => {
		mockLocationProvider.requestPermission.mockResolvedValue('denied')
		mockAppActive = false
		const { renderer, queryClient } = await renderProbe('op-1')
		expect(mockLocationProvider.start).not.toHaveBeenCalled()

		mockLocationProvider.getPermissionState.mockResolvedValue('granted')
		mockAppActive = true
		await act(async () => {
			renderer.update(
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(Probe, { operationId: 'op-1', isPaused: false }),
				),
			)
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(mockLocationProvider.start).toHaveBeenCalledTimes(1)
	})
})

describe('usePositionTracking teardown', () => {
	it('detaches the JS subscriptions on unmount without stopping the provider', async () => {
		const { renderer } = await renderProbe('op-1')
		expect(mockLocationProvider.start).toHaveBeenCalledTimes(1)

		await act(async () => {
			renderer.unmount()
		})

		expect(mockDetach).toHaveBeenCalledTimes(1)
		expect(mockLocationProvider.stop).not.toHaveBeenCalled()
	})

	it('does not stop the provider when operationId goes back to null', async () => {
		const { renderer, queryClient } = await renderProbe('op-1')

		await act(async () => {
			renderer.update(
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(Probe, { operationId: null, isPaused: false }),
				),
			)
			await Promise.resolve()
		})

		expect(mockDetach).toHaveBeenCalled()
		expect(mockLocationProvider.stop).not.toHaveBeenCalled()
	})
})

// MainTabs passes `null` for reasons that have nothing to do with
// tracking actually ending (the Assignment query hasn't answered yet — permanently so
// while offline), as well as for the one reason that does. Only `stopPositionTracking`
// (a real ending) may clear the persisted Operation now; this hook only ever writes it.
describe('usePositionTracking active-operation persistence', () => {
	it('persists the operationId/name once known', async () => {
		await renderProbe('op-1')

		expect(mockPersistActiveOperationId).toHaveBeenCalledWith('op-1')
	})

	it('does not clear the persisted Operation on a mount with no operationId yet', async () => {
		await renderProbe(null)

		expect(mockPersistActiveOperationId).not.toHaveBeenCalled()
		expect(mockPersistActiveOperationName).not.toHaveBeenCalled()
	})

	it('does not clear the persisted Operation when a live operationId goes back to null', async () => {
		const { renderer, queryClient } = await renderProbe('op-1')
		expect(mockPersistActiveOperationId).toHaveBeenCalledWith('op-1')
		mockPersistActiveOperationId.mockClear()
		mockPersistActiveOperationName.mockClear()

		await act(async () => {
			renderer.update(
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(Probe, { operationId: null, isPaused: false }),
				),
			)
			await Promise.resolve()
		})

		expect(mockPersistActiveOperationId).not.toHaveBeenCalled()
		expect(mockPersistActiveOperationName).not.toHaveBeenCalled()
	})
})

describe('usePositionTracking pause', () => {
	// La Pause ne coupe plus le flux LOCAL : un équipage en Pause veut toujours se voir
	// sur sa propre carte. Ce qui est coupé, c'est l'émission — dans la config native.
	it('keeps surfacing the local fix while paused', async () => {
		const reading = readingFixture()
		await renderProbe('op-1', true)

		const onLocation = mockLocationProvider.start.mock.calls[0][0] as (r: LocationReading) => void
		await act(async () => {
			onLocation(reading)
			await Promise.resolve()
		})

		expect(hookResult.lastReading).toEqual(reading)
	})
})
