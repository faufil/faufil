// Le cycle de vie de la config du service HTTP natif : son amorçage
// depuis le stockage persisté au démarrage à froid, et sa mise à jour à chaud.
//
// Fichier séparé pour la même raison que les autres suites de ce provider : il conserve
// un état de module (promesse de readiness) que Jest ne réinitialise que par fichier.
//
// Ce que ces tests protègent vient d'une régression passée : la config native y
// était posée UNIQUEMENT par `setConfig`, donc effacée par `ready({reset: true})` à chaque
// démarrage à froid, et le renouvellement de jeton reposait sur un `onAuthorization` qui
// n'est jamais émis sans le groupe de config `authorization`.

const mockReady = jest.fn()
const mockSetConfig = jest.fn()
const mockOnHttp = jest.fn()
const mockGetState = jest.fn()
const mockGetCount = jest.fn()
// Hoisted (rather than the plain `jest.fn()` literal the other two used to be) so
// the cold-start-Pause describe block below can assert on native start()/stop() calls
// across a `freshProvider()` reset, exactly like the other mocks in this file already do.
const mockStart = jest.fn()
const mockStop = jest.fn()

jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		DesiredAccuracy: { High: 0 },
		AuthorizationStatus: { Always: 3, WhenInUse: 2, Denied: 0 },
		LocationFilterPolicy: { PassThrough: 0, Adjust: 1, Conservative: 2 },
		ready: (...args: unknown[]) => mockReady(...args),
		setConfig: (...args: unknown[]) => mockSetConfig(...args),
		onHttp: (...args: unknown[]) => mockOnHttp(...args),
		getState: (...args: unknown[]) => mockGetState(...args),
		getCount: (...args: unknown[]) => mockGetCount(...args),
		start: (...args: unknown[]) => mockStart(...args),
		stop: (...args: unknown[]) => mockStop(...args),
		onLocation: jest.fn(() => ({ remove: jest.fn() })),
		onHeartbeat: jest.fn(() => ({ remove: jest.fn() })),
		onMotionChange: jest.fn(() => ({ remove: jest.fn() })),
		onConnectivityChange: jest.fn(() => ({ remove: jest.fn() })),
		requestPermission: jest.fn(),
		getCurrentPosition: jest.fn(),
	},
}))

jest.mock('../device-event', () => ({ reportDeviceEvent: jest.fn() }))

jest.mock('../field-debug', () => ({ isFieldDebugLoggingEnabled: () => false }))

// The provider now writes the "last transmitted" mark itself, at module level (see
// below); every test in this file that goes through `ensureReady()` would otherwise touch
// the real AsyncStorage-backed `last-report.ts`.
const mockPersistLastReportedAt = jest.fn()
jest.mock('../last-report', () => ({
	persistLastReportedAt: (...args: unknown[]) => mockPersistLastReportedAt(...args),
}))

const mockRecordRequestSucceeded = jest.fn()
const mockRecordRequestFailed = jest.fn()
jest.mock('../liaison-store', () => ({
	recordRequestSucceeded: (...args: unknown[]) => mockRecordRequestSucceeded(...args),
	recordRequestFailed: (...args: unknown[]) => mockRecordRequestFailed(...args),
}))

const mockLoadActiveOperationId = jest.fn()
jest.mock('../active-operation', () => ({
	loadActiveOperationId: (...args: unknown[]) => mockLoadActiveOperationId(...args),
}))

const mockLoadCachedToken = jest.fn()
const mockGetAuthToken = jest.fn()
jest.mock('../auth-client', () => ({
	loadCachedToken: (...args: unknown[]) => mockLoadCachedToken(...args),
	getAuthToken: (...args: unknown[]) => mockGetAuthToken(...args),
}))

const mockLoadMissionContext = jest.fn()
jest.mock('../mission-context', () => ({
	loadMissionContext: (...args: unknown[]) => mockLoadMissionContext(...args),
}))

const mockLoadStoredSelection = jest.fn()
jest.mock('../server-profile', () => ({
	loadStoredSelection: (...args: unknown[]) => mockLoadStoredSelection(...args),
	resolveProfile: () => ({ apiUrl: 'https://api.navis.test' }),
}))

import type { LocationProvider } from './types'

// `ensureReady()` mémorise sa promesse pour toute la vie du module, donc un seul appel à
// `ready()` a lieu par registre de modules. `jest.clearAllMocks()` ne défait pas cette
// mémorisation : sans repartir d'un module neuf, tous les tests sauf le premier
// observeraient un `mockReady` vide. Chaque test recharge donc le provider.
// `require`, et non un `import()` dynamique : Jest tourne ici en CommonJS, où `import()`
// lève « A dynamic import callback was invoked without --experimental-vm-modules ».
function freshProvider(): LocationProvider {
	jest.resetModules()
	return (require('./transistorsoft-provider') as { transistorsoftProvider: LocationProvider })
		.transistorsoftProvider
}

function readyConfig() {
	return mockReady.mock.calls[0]?.[0] as {
		reset?: boolean
		http?: {
			url?: string
			headers?: Record<string, string>
			autoSync?: boolean
			batchSync?: boolean
		}
		persistence?: {
			extras?: Record<string, unknown>
			maxDaysToPersist?: number
			maxRecordsToPersist?: number
		}
	}
}

beforeEach(() => {
	jest.clearAllMocks()
	mockReady.mockResolvedValue({ enabled: false })
	mockSetConfig.mockResolvedValue({ enabled: false })
	mockGetState.mockResolvedValue({ enabled: false, isMoving: false })
	mockStart.mockResolvedValue({ enabled: true, isMoving: false })
	mockStop.mockResolvedValue({ enabled: false, isMoving: false })
	mockLoadStoredSelection.mockResolvedValue({ profileId: 'production', offgridAddress: '' })
	mockLoadCachedToken.mockResolvedValue(undefined)
	mockGetAuthToken.mockReturnValue('persisted-token')
	mockLoadActiveOperationId.mockResolvedValue('op-persisted')
	mockLoadMissionContext.mockResolvedValue(null)
	mockOnHttp.mockReturnValue({ remove: jest.fn() })
	mockGetCount.mockResolvedValue(0)
})

describe('amorçage de la config de sync au démarrage à froid', () => {
	// Le cœur du ticket. `reset: true` réapplique le littéral passé à `ready()` à chaque
	// démarrage à froid ; tout ce qui n'est posé que par `setConfig` disparaît là. Ces
	// trois champs doivent donc être DANS ce littéral, pas poussés après coup.
	it("place l'URL, le jeton et l'operationId dans le littéral de ready(), pas après", async () => {
		const provider = freshProvider()
		await provider.updateSyncConfig({
			url: 'https://ignored.test/api/v1/position',
			token: 'ignored',
			operationId: 'ignored',
			paused: false,
		})

		const config = readyConfig()
		expect(config.reset).toBe(true)
		expect(config.http?.url).toBe('https://api.navis.test/api/v1/position')
		expect(config.http?.headers?.Authorization).toBe('Bearer persisted-token')
		expect(config.persistence?.extras).toEqual({ operationId: 'op-persisted' })
	})

	it('lit le jeton depuis le Keychain avant de le poser — un process relancé a un cache vide', async () => {
		const provider = freshProvider()
		await provider.updateSyncConfig({
			url: 'https://x.test/api/v1/position',
			token: 't',
			operationId: 'op',
			paused: false,
		})

		// `loadCachedToken` réhydrate le cache mémoire ; sans lui `getAuthToken()` renvoie
		// null dans un process que l'OS vient de redémarrer en headless.
		expect(mockLoadCachedToken).toHaveBeenCalled()
	})

	// Le SDK est désormais l'émetteur : c'est la bascule que tout le chantier visait.
	it('active autoSync — le service natif est désormais l’émetteur', async () => {
		const provider = freshProvider()
		await provider.updateSyncConfig({
			url: 'https://x.test/api/v1/position',
			token: 't',
			operationId: 'op',
			paused: false,
		})

		expect(readyConfig().http?.autoSync).toBe(true)
		expect(readyConfig().http?.batchSync).toBe(true)
	})

	// Une Pause en cours au démarrage à froid ne doit pas repartir en émettant.
	// Meilleur effort : la garantie reste serveur.
	it('démarre avec autoSync coupé si une Pause était en cours', async () => {
		mockLoadMissionContext.mockResolvedValue({ assetStatus: { code: 'unavailable' } })
		const provider = freshProvider()
		await provider.updateSyncConfig({
			url: 'https://x.test/api/v1/position',
			token: 't',
			operationId: 'op',
			paused: true,
		})

		expect(readyConfig().http?.autoSync).toBe(false)
	})

	// La rétention est un choix, pas le défaut du SDK (1 jour), qui ferait perdre
	// la trace d'un équipage hors réseau plus de 24 h.
	it('fixe explicitement la rétention de la file native', async () => {
		const provider = freshProvider()
		await provider.updateSyncConfig({
			url: 'https://x.test/api/v1/position',
			token: 't',
			operationId: 'op',
			paused: false,
		})

		expect(readyConfig().persistence?.maxDaysToPersist).toBe(3)
		expect(readyConfig().persistence?.maxRecordsToPersist).toBe(20_000)
	})
})

// One of the ticket's own acceptance criteria: a Pause
// (`stop()`) must not "se relever tout seul" the moment a screen mounts and calls
// `start()` again — a cold app open while the last known state was Paused is exactly
// that case, and it has no `pauseAcquisition()` call of its own to gate on (the JS thread
// wasn't running to make one). `start()` must consult the same persisted signal
// `http.autoSync` above already reads.
describe('démarre sans relancer l’acquisition si une Pause était en cours', () => {
	async function settle() {
		await new Promise((resolve) => setTimeout(resolve, 0))
	}

	it('ne redémarre pas le SDK natif si la dernière Pause connue était active', async () => {
		mockLoadMissionContext.mockResolvedValue({ assetStatus: { code: 'unavailable' } })
		const provider = freshProvider()

		provider.start(jest.fn())
		await settle()

		expect(mockStart).not.toHaveBeenCalled()
	})

	it('redémarre normalement quand la dernière Pause connue était levée', async () => {
		mockLoadMissionContext.mockResolvedValue({ assetStatus: { code: 'available' } })
		const provider = freshProvider()

		provider.start(jest.fn())
		await settle()

		expect(mockStart).toHaveBeenCalledTimes(1)
	})

	it('un resumeAcquisition() explicite lève la Pause héritée du démarrage à froid', async () => {
		mockLoadMissionContext.mockResolvedValue({ assetStatus: { code: 'unavailable' } })
		const provider = freshProvider()
		provider.start(jest.fn())
		await settle()
		expect(mockStart).not.toHaveBeenCalled()

		await provider.resumeAcquisition()

		expect(mockStart).toHaveBeenCalledTimes(1)
	})
})

describe('mise à jour à chaud de la config de sync', () => {
	it('pousse URL, jeton et operationId au SDK', async () => {
		const provider = freshProvider()
		await provider.updateSyncConfig({
			url: 'https://api.navis.test/api/v1/position',
			token: 'fresh-token',
			operationId: 'op-42',
			paused: false,
		})

		expect(mockSetConfig).toHaveBeenCalledWith({
			http: {
				url: 'https://api.navis.test/api/v1/position',
				headers: { Authorization: 'Bearer fresh-token' },
				autoSync: true,
			},
			persistence: { extras: { operationId: 'op-42' } },
		})
	})

	it('attend la readiness du SDK avant de configurer', async () => {
		const provider = freshProvider()
		await provider.updateSyncConfig({
			url: 'https://api.navis.test/api/v1/position',
			token: 't',
			operationId: 'op',
			paused: false,
		})

		expect(mockReady).toHaveBeenCalled()
		expect(mockReady.mock.invocationCallOrder[0]).toBeLessThan(
			mockSetConfig.mock.invocationCallOrder[0] as number,
		)
	})
})

describe('le renouvellement du jeton ne passe pas par onAuthorization', () => {
	// Le garde qui manquait. `onAuthorization` n'est émis QUE en réponse à un appel du SDK
	// vers `authorization.refreshUrl`, piloté par le groupe de config top-level
	// `authorization`. L'ancien code avait câblé le handler en ne posant que `http.headers`, donc
	// il n'a jamais pu s'exécuter.
	//
	// Ce test fige la décision inverse : on ne configure PAS `authorization`, parce que la
	// session Better Auth (jeton opaque de 7 jours, prolongé à chaque `getSession`, donc à
	// chaque lot ingéré) n'a pas de couple access/refresh à faire tourner. Si
	// quelqu'un rebranche un jour un handler `onAuthorization`, ce test doit le forcer à
	// configurer le groupe qui le déclenche — ou à ne pas le brancher du tout.
	it("ne déclare pas de groupe `authorization`, donc n'attend rien de onAuthorization", async () => {
		const provider = freshProvider()
		await provider.updateSyncConfig({
			url: 'https://x.test/api/v1/position',
			token: 't',
			operationId: 'op',
			paused: false,
		})

		expect(readyConfig()).not.toHaveProperty('authorization')
	})
})

describe('robustesse de l’amorçage', () => {
	it('démarre quand même si le stockage est illisible — sans URL plutôt que sans suivi', async () => {
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
		mockLoadStoredSelection.mockRejectedValue(new Error('keychain unavailable'))

		const provider = freshProvider()
		await provider.updateSyncConfig({
			url: 'https://x.test/api/v1/position',
			token: 't',
			operationId: 'op',
			paused: false,
		})

		// `ready()` a bien été appelé : une lecture de stockage qui échoue dégrade la
		// remontée, elle ne doit pas empêcher le suivi de démarrer.
		expect(mockReady).toHaveBeenCalled()
		const config = readyConfig()
		expect(config.http?.url).toBeUndefined()
		expect(config.persistence?.extras).toBeUndefined()
		warn.mockRestore()
	})
})

// The Operation picker's one production-path SDK-state read. Deliberately not
// behind `ensureReady()`, same as `diagnostics.readState()`: a never-configured SDK must
// read as "not tracking", not as a forced start.
describe('isTracking', () => {
	it('reports the live enabled state without waiting for ready()', async () => {
		mockGetState.mockResolvedValue({ enabled: true, isMoving: false })

		const provider = freshProvider()
		await expect(provider.isTracking()).resolves.toBe(true)
		expect(mockReady).not.toHaveBeenCalled()
	})

	it('reports false when the SDK was never started', async () => {
		mockGetState.mockResolvedValue({ enabled: false, isMoving: false })

		const provider = freshProvider()
		await expect(provider.isTracking()).resolves.toBe(false)
	})
})

// Le garde central contre la régression du chronomètre « dernière transmission ».
//
// Un lot ignoré (Pause, pas d'Assignment, relevé invalide) répond 2xx.
// S'abonner à `event.success` ferait donc avancer la marque « dernière transmission »
// pendant une Pause, en affichant des envois frais alors que rien n'est enregistré — la
// régression exacte déjà livrée une fois. Le provider doit lire le corps.
describe('onReportAccepted ne se déclenche que sur une acceptation réelle', () => {
	function emitHttp(event: { success: boolean; status: number; responseText?: string }) {
		const provider = freshProvider()
		const listener = jest.fn()
		provider.onReportAccepted(listener)
		// Le dernier abonnement est celui d'`onReportAccepted` ; le premier est le journal
		// de débogage installé par `ensureReady`.
		const handler = mockOnHttp.mock.calls.at(-1)?.[0] as (e: unknown) => void
		handler(event)
		return listener
	}

	it('se déclenche quand le serveur a retenu au moins une position', () => {
		const listener = emitHttp({
			success: true,
			status: 200,
			responseText: JSON.stringify({ accepted: 3, stored: 3, ignored: 0 }),
		})

		expect(listener).toHaveBeenCalledTimes(1)
		expect(listener.mock.calls[0]?.[0]).toBeInstanceOf(Date)
	})

	it('reste muet sur un 200 qui n’a rien retenu — le cas de la Pause', () => {
		const listener = emitHttp({
			success: true,
			status: 200,
			responseText: JSON.stringify({ accepted: 0, ignored: 2, reasons: { paused: 2 } }),
		})

		expect(listener).not.toHaveBeenCalled()
	})

	it('reste muet sur un échec HTTP', () => {
		const listener = emitHttp({ success: false, status: 401, responseText: 'UNAUTHORIZED' })

		expect(listener).not.toHaveBeenCalled()
	})

	it('reste muet sur un corps illisible plutôt que de supposer une acceptation', () => {
		// Se tromper dans ce sens fige le chronomètre, ce qui se voit. Se tromper dans
		// l'autre le fait mentir, ce qui ne se voit pas.
		const listener = emitHttp({ success: true, status: 200, responseText: 'not json' })

		expect(listener).not.toHaveBeenCalled()
	})
})

// La Pause coupe l'émetteur natif à chaud. Meilleur effort assumé : ce
// chemin ne s'applique que si le thread JS tourne, et la garantie qu'une Pause
// n'enregistre ni ne diffuse rien reste celle du serveur.
describe('la Pause coupe autoSync à chaud', () => {
	it('coupe autoSync quand le Moyen passe en Pause', async () => {
		const provider = freshProvider()
		await provider.updateSyncConfig({
			url: 'https://api.navis.test/api/v1/position',
			token: 't',
			operationId: 'op-42',
			paused: true,
		})

		expect(mockSetConfig).toHaveBeenCalledWith(
			expect.objectContaining({ http: expect.objectContaining({ autoSync: false }) }),
		)
	})
})

// La Liaison était alimentée par les issues d'envoi de `position-report.ts`.
// Ayant supprimé ce fichier, elle aurait perdu sa source principale sans que rien ne
// le signale : react-query seul ne bat presque jamais quand l'app est en arrière-plan.
// Ces tests figent son remplacement.
describe('la Liaison est alimentée par les issues du service natif', () => {
	async function emitHttp(event: { success: boolean; status: number; responseText?: string }) {
		const provider = freshProvider()
		// L'abonnement est posé dans le `.then()` de `ready()` : il faut donc que la
		// readiness ait résolu avant de pouvoir jouer un événement.
		await provider.updateSyncConfig({
			url: 'https://x.test/api/v1/position',
			token: 't',
			operationId: 'op',
			paused: false,
		})
		// Le premier abonnement `onHttp` est celui posé par `ensureReady`, qui porte à la
		// fois le journal de débogage et l'alimentation de la Liaison.
		const handler = mockOnHttp.mock.calls[0]?.[0] as (e: unknown) => void
		handler(event)
	}

	it('compte un aller-retour réussi, même si le lot a été ignoré', async () => {
		// Un lot ignoré pour cause de Pause a quand même prouvé que l'échange fonctionne,
		// et c'est exactement la question que pose la Liaison.
		await emitHttp({
			success: true,
			status: 200,
			responseText: JSON.stringify({ accepted: 0, reasons: { paused: 2 } }),
		})

		expect(mockRecordRequestSucceeded).toHaveBeenCalledTimes(1)
		expect(mockRecordRequestFailed).not.toHaveBeenCalled()
	})

	it('compte un échec quand la requête elle-même a échoué', async () => {
		await emitHttp({ success: false, status: 0, responseText: '' })

		expect(mockRecordRequestFailed).toHaveBeenCalledTimes(1)
		expect(mockRecordRequestSucceeded).not.toHaveBeenCalled()
	})
})

// La marque « dernière transmission » avance désormais depuis cet
// abonnement `onHttp` de module, et non plus depuis l'abonnement séparé du hook React
// `usePositionTracking` (qui ne tourne que si `MainTabs` est monté). C'est ce qui a laissé
// la marque figée pendant une heure de trace en arrière-plan alors que le service natif
// livrait bel et bien : rien n'écoutait `onHttp` en dehors de cet écran.
describe('la marque « dernière transmission » avance au niveau du module, sans dépendre du hook React', () => {
	async function emitHttp(event: { success: boolean; status: number; responseText?: string }) {
		const provider = freshProvider()
		await provider.updateSyncConfig({
			url: 'https://x.test/api/v1/position',
			token: 't',
			operationId: 'op',
			paused: false,
		})
		// Même abonnement que celui qui alimente la Liaison — un seul `onHttp` posé par
		// `ensureReady`, qui porte désormais les trois responsabilités (Liaison, journal
		// de débogage, marque de transmission).
		const handler = mockOnHttp.mock.calls[0]?.[0] as (e: unknown) => void
		handler(event)
	}

	it('persiste la marque sur une acceptation réelle', async () => {
		await emitHttp({
			success: true,
			status: 200,
			responseText: JSON.stringify({ accepted: 2, ignored: 0 }),
		})

		expect(mockPersistLastReportedAt).toHaveBeenCalledTimes(1)
		expect(mockPersistLastReportedAt.mock.calls[0]?.[0]).toBeInstanceOf(Date)
	})

	it('reste muet sur un 200 sans acceptation — la Pause ne doit pas faire avancer le chronomètre', async () => {
		await emitHttp({
			success: true,
			status: 200,
			responseText: JSON.stringify({ accepted: 0, reasons: { paused: 2 } }),
		})

		expect(mockPersistLastReportedAt).not.toHaveBeenCalled()
	})

	it('reste muet sur un échec HTTP', async () => {
		await emitHttp({ success: false, status: 401, responseText: 'UNAUTHORIZED' })

		expect(mockPersistLastReportedAt).not.toHaveBeenCalled()
	})
})

// Le fait natif live qui distingue « la marque est périmée parce que rien ne
// l'observait » de « la marque est périmée parce que la remontée s'est vraiment arrêtée » :
// voir active-operation-status.ts, `pendingRecordCount`.
describe('getPendingRecordCount', () => {
	it('renvoie le compte natif de relevés non encore acquittés', async () => {
		mockGetCount.mockResolvedValue(3)

		const provider = freshProvider()
		await expect(provider.getPendingRecordCount()).resolves.toBe(3)
	})

	it('renvoie zéro quand la file native est vide', async () => {
		mockGetCount.mockResolvedValue(0)

		const provider = freshProvider()
		await expect(provider.getPendingRecordCount()).resolves.toBe(0)
	})
})
