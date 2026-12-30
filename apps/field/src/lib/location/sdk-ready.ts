// The SDK's `ready()`: when it is called, with which config, and what it plugs back in.
//
// Once per process is not enough on Android. When the screen is destroyed while the process
// lives on, the vendor's module drops every native listener it had (`onHostDestroy`: "Cleared
// callbacks", and its own "already ready" flag goes false). It only plugs them back in from a
// new `ready()`. Without one, positions still leave through the native uploader, but nothing
// reaches this JavaScript any more: no « Dernier envoi », no arrival at a POI, no heartbeat in
// the Journal, until the process restarts. So the root interface reports its unmount here, and
// the next `ensureReady()` calls `ready()` again with the live config. A plain re-render does not
// unmount the root, so it calls nothing.
//
// The JavaScript subscriptions are not affected by that destruction (they live in this runtime,
// which survives), so `onHttp` below is subscribed once per process, never per `ready()`.
import { Platform } from 'react-native'
import BackgroundGeolocation, {
	type HttpEvent,
	type Subscription,
} from 'react-native-background-geolocation'

import { loadActiveOperationId } from '../active-operation'
import { getAuthToken, loadCachedToken } from '../auth-client'
import { logDiagnosticEvent } from '../diagnostic-log'
import { isFieldDebugLoggingEnabled } from '../field-debug'
import { persistLastReportedAt } from '../last-report'
import { recordRequestFailed, recordRequestSucceeded } from '../liaison-store'
import { loadMissionContext } from '../mission-context'
import { loadStoredSelection, resolveProfile } from '../server-profile'
import { loadSoloOuting } from '../solo-outing-store'
import { loadTrialGuard, showsTrialIndicator } from '../trial-guard-store'
import { fieldDebugLog, getFieldDebugLog, summarizeLicenseStatus } from './debug-log'
import { type SdkRuntimeState, buildSdkConfig } from './sdk-config'
import { ensureServiceNotificationChannel } from './service-notification'

// L'ingestion REST du service HTTP natif. Versionnée : l'URL est persistée
// dans la config native des appareils déployés, la renommer les laisserait en rade.
const POSITION_SYNC_PATH = '/api/v1/position'

export const EMPTY_RUNTIME: SdkRuntimeState = {
	url: null,
	token: null,
	operationId: null,
	paused: false,
	soloAwake: false,
	trialIndicator: false,
}

// The three fields the native HTTP service needs to work with no JS
// running at all: where to POST, with which credential, and for which Operation.
//
// They are read from the SAME persisted sources the headless task already relies on
// (AsyncStorage / Keychain, all plain functions rather than hooks) because the moment
// they matter most is precisely the moment there is no React tree to ask: a cold start
// that stops at the login screen, or a JS process the OS restarted headless.
//
// The ordering is load-bearing. `ready({reset: true})` re-applies its literal on every
// cold start; anything written only by `setConfig` is wiped there. Seeding must therefore
// happen BEFORE `ready()`, not after it — pushing these afterwards would leave a window
// (however short) where the SDK holds `autoSync` with no URL, and would leave them gone
// entirely on any start that never reaches an authenticated screen.
async function loadPersistedSyncConfig(): Promise<SdkRuntimeState> {
	try {
		const [selection, operationId, missionContext] = await Promise.all([
			loadStoredSelection(),
			loadActiveOperationId(),
			// The Pause state has to be seeded too, from the same persisted context
			// the headless task reads. Without it, a cold start during a Pause would resume
			// uploading until React mounted and said otherwise.
			loadMissionContext(),
		])
		// The in-memory token cache is empty in a freshly (re)started process — App.tsx
		// awaits this same call at boot, but a headless restart never runs App.tsx.
		await loadCachedToken()
		// The phone's own copy of the running Sortie: `ready({reset: true})`
		// would otherwise drop the awake settings on every cold start.
		const soloOuting = operationId ? await loadSoloOuting(operationId) : null
		const trialGuard = operationId ? await loadTrialGuard(operationId) : null
		return {
			url: `${resolveProfile(selection).apiUrl}${POSITION_SYNC_PATH}`,
			token: getAuthToken(),
			operationId,
			paused: missionContext?.assetStatus?.code === 'unavailable',
			soloAwake: soloOuting !== null,
			trialIndicator: showsTrialIndicator(trialGuard),
		}
	} catch (error) {
		// Never let a storage read failure stop `ready()`: tracking without native sync
		// is degraded, tracking not starting at all is a silent outage.
		console.warn('[transistorsoftProvider] could not seed native sync config', error)
		return EMPTY_RUNTIME
	}
}

// « le serveur a-t-il RETENU ce lot ? », lu dans le corps de la réponse.
//
// Un rejet définitif répond 2xx (Pause, pas d'Assignment), donc
// `event.success` ne veut plus dire « position retenue ». S'y fier ferait avancer le
// chronomètre pendant une Pause, ce qui est exactement une régression déjà livrée : la
// notification annoncerait des transmissions fraîches alors que rien n'est enregistré.
//
// Tolérant par construction : un corps absent, illisible ou d'une forme inattendue compte
// pour zéro accepté. Se tromper dans ce sens fige le chronomètre, ce qui se voit ; se
// tromper dans l'autre le fait mentir, ce qui ne se voit pas.
//
// headless-task.ts applique exactement la même lecture à l'événement headless `http`
// (mêmes champs `success`/`responseText`, source unique).
export function acceptedCount(responseText: string | null | undefined): number {
	if (!responseText) return 0
	try {
		const body = JSON.parse(responseText) as { accepted?: unknown }
		return typeof body.accepted === 'number' && body.accepted > 0 ? body.accepted : 0
	} catch {
		return 0
	}
}

// What the device sends and what the server does with it, in the field debug log.
function logSyncHttpEvent(event: HttpEvent, accepted: number): void {
	if (event.success && accepted > 0) {
		fieldDebugLog(`Sync HTTP ${event.status} — ${accepted} position(s) retenue(s)`)
	} else if (event.success) {
		// 2xx with nothing accepted: Pause, no Assignment, invalid reading. The body carries the
		// reason, which is the useful part.
		fieldDebugLog(`Sync HTTP ${event.status} — lot ignoré : ${event.responseText}`)
	} else {
		fieldDebugLog(`Sync HTTP ÉCHEC ${event.status} — ${event.responseText}`)
	}
}

// Subscribed once per process to `BackgroundGeolocation.onHttp`, after the first `ready()`.
function handleSyncHttpEvent(event: HttpEvent): void {
	// Position uploads are the free, permanent heartbeat of the Liaison ("does the exchange
	// really work?"). The HTTP outcome is what counts: a batch ignored during a Pause still
	// proves the network round trip works, which is the question asked.
	if (event.success) recordRequestSucceeded()
	else recordRequestFailed()

	// The "last transmission" mark is written here, at module level, rather than
	// in the `onReportAccepted` subscription of the React hook `usePositionTracking`, which only
	// runs while `MainTabs` is mounted. This subscription lives from the first resolved
	// `ensureReady()` for the rest of the process, including a live JS thread whose current
	// screen never mounted that hook. A frozen or absent JS thread: see headless-task.ts
	// (Android) and `pendingRecordCount` in active-operation-status.ts (honest fallback,
	// typically iOS).
	const accepted = acceptedCount(event.responseText)
	if (event.success && accepted > 0) void persistLastReportedAt(new Date())
	if (isFieldDebugLoggingEnabled()) logSyncHttpEvent(event, accepted)
}

type ReadyReason = 'cold-start' | 'interface-recreated'

const REASON_LABEL: Record<ReadyReason, string> = {
	'cold-start': 'démarrage',
	'interface-recreated': 'interface recréée',
}

export interface SdkReadyHooks {
	// Cold start: the state read from storage, which the provider adopts as its own.
	seeded(state: SdkRuntimeState): void
	// Interface recreated: the provider's live state (Pause, Operation, token, Sortie), which
	// is newer than what storage holds.
	current(): SdkRuntimeState
	// The awake mode of a Sortie en solo, which `ready()` alone does not re-enter.
	afterReady(): Promise<void>
}

export interface SdkReadiness {
	// Resolves to whether the SDK was already tracking at readiness time.
	ensureReady(): Promise<boolean>
	// The root interface unmounted (Android: the screen is being destroyed).
	interfaceUnmounted(): void
	// The root interface mounted. Calls `ready()` again only after an unmount.
	interfaceMounted(): void
}

export function createSdkReadiness(hooks: SdkReadyHooks): SdkReadiness {
	let readyPromise: Promise<boolean> | null = null
	let stale = false
	let httpSubscription: Subscription | null = null

	async function runReady(reason: ReadyReason): Promise<boolean> {
		let config: SdkRuntimeState
		if (reason === 'cold-start') {
			await ensureServiceNotificationChannel()
			config = await loadPersistedSyncConfig()
			hooks.seeded(config)
		} else {
			config = hooks.current()
		}
		logDiagnosticEvent('info', `Suivi : ready() (${REASON_LABEL[reason]})`)
		// `reset: true` makes `ready()` apply this config on every launch instead of
		// the one the SDK persisted natively from a previous run (which is how a device
		// kept showing the SDK's `[CHANGEME]` placeholder in the Android
		// background-permission dialog). The runtime-mutable fields come from storage on a
		// cold start, from memory after a recreated interface. A Sortie en solo comes back awake.
		const state = await BackgroundGeolocation.ready({ reset: true, ...buildSdkConfig(config) })
		await hooks
			.afterReady()
			.catch((error: unknown) => console.warn('[transistorsoftProvider] awake start failed', error))
		// Reads back whatever's already in the native log at this point (this very `ready()`
		// call is the startup event whose license validation we're summarizing): an explicit
		// verdict written into the log itself, not a pointer to a native log line.
		if (isFieldDebugLoggingEnabled()) {
			const startupLog = await getFieldDebugLog()
			fieldDebugLog(
				`BackgroundGeolocation prêt (enabled=${state.enabled}) — ${summarizeLicenseStatus(startupLog)}`,
			)
		}
		// The upload being native, the field log is the ONLY place that still shows what
		// the device sends and what the server does with it. Once per process: a second
		// subscription would write every « Sync HTTP » line twice.
		if (!httpSubscription) httpSubscription = BackgroundGeolocation.onHttp(handleSyncHttpEvent)
		return Boolean(state.enabled)
	}

	function ensureReady(): Promise<boolean> {
		if (readyPromise && stale) {
			stale = false
			readyPromise = readyPromise
				.catch(() => false)
				.then(() => runReady('interface-recreated'))
				.catch((error: unknown) => {
					// Let the next caller try again rather than keep a failed readiness forever.
					stale = true
					throw error
				})
		}
		if (!readyPromise) readyPromise = runReady('cold-start')
		return readyPromise
	}

	return {
		ensureReady,
		interfaceUnmounted() {
			// iOS keeps its listeners when the interface goes, and has no headless mode.
			if (Platform.OS === 'android' && readyPromise) stale = true
		},
		interfaceMounted() {
			if (stale) {
				ensureReady().catch((error: unknown) =>
					console.warn('[transistorsoftProvider] ready after reopen failed', error),
				)
			}
		},
	}
}
