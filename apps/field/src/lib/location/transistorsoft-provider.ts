// Background-capable provider — survives Doze/App Nap via a persistent Android
// foreground service / iOS background location mode. Free in DEBUG
// builds with no license key; a production license is a separate future decision,
// not required to build or verify this provider.
//
// `ready()` must only be called once per app lifecycle (transistorsoft's own
// requirement) — memoized here so the LocationProvider interface's `start()`/
// `stop()` stay simple and idempotent from the caller's side.

import { Platform } from 'react-native'

// `AuthorizationStatus`/`DesiredAccuracy` are NOT real named exports at
// runtime despite the package's own .d.ts claiming so (`export * from
// '@transistorsoft/background-geolocation-types'` — a types-only package,
// re-exported at the type level but not mirrored in the real src/index.js).
// They're `static get` properties on the default-exported class instead —
// confirmed by reading that file directly after a real device run threw
// `TypeError: Cannot read property 'Always' of undefined` on the named-import
// version of this code.
import BackgroundGeolocation, {
	type HttpEvent,
	type Location,
	type Subscription,
} from 'react-native-background-geolocation'

import { sdkBatteryLevelPercent, sdkSensorValueOrNull } from '@faufil/domain'
import { loadActiveOperationId } from '../active-operation'
import { getAuthToken, loadCachedToken } from '../auth-client'
import { reportDeviceEvent } from '../device-event'

import { isFieldDebugLoggingEnabled } from '../field-debug'
import { persistLastReportedAt } from '../last-report'
import { recordRequestFailed, recordRequestSucceeded } from '../liaison-store'
import { loadMissionContext } from '../mission-context'
import { loadStoredSelection, resolveProfile } from '../server-profile'
import { loadSoloOuting } from '../solo-outing-store'
import { loadTrialGuard, showsTrialIndicator } from '../trial-guard-store'
import {
	fieldDebugLog,
	fieldDebugLogReading,
	getFieldDebugLog,
	summarizeLicenseStatus,
} from './debug-log'
import { SOLO_AWAKE_FIX_INTERVAL_MS, type SdkRuntimeState, buildSdkConfig } from './sdk-config'
import { ensureServiceNotificationChannel } from './service-notification'
import type { BatteryOptimizationStatus, LocationProvider } from './types'

// L'ingestion REST du service HTTP natif. Versionnée : l'URL est persistée
// dans la config native des appareils déployés, la renommer les laisserait en rade.
const POSITION_SYNC_PATH = '/api/v1/position'

let readyPromise: Promise<boolean> | null = null
let locationSubscription: Subscription | null = null
let heartbeatSubscription: Subscription | null = null
let connectivitySubscription: Subscription | null = null
let motionSubscription: Subscription | null = null
// "the native SDK has been asked to track", apart from "this JS process has
// listeners attached" (`attachGeneration` below): one flag for both let a React unmount stop
// the native SDK. Also guards a second `start()` fired on return from the OS's location
// settings while the first is in flight ("Waiting for previous start action to complete").
let nativeStartRequested = false
// Bumped by every `start()`/detach/stop: an overtaken `start()` attaches nothing.
let attachGeneration = 0

// The last known Pause state, seeded from persisted storage
// in `ensureReady()` and kept current by `pauseAcquisition()`/`resumeAcquisition()`.
// Consulted by `requestNativeStart()` so a screen mounting while a Pause is already in
// force — a fresh app open, a Pause the device only just learned about — never resumes
// acquisition on its own: resume is an explicit gesture (décision 5), not a
// side effect of mounting.
let acquisitionPaused = false

// `buildSdkConfig`'s runtime half, seeded at cold start, kept for every `reset()`.
const EMPTY_RUNTIME: SdkRuntimeState = {
	url: null,
	token: null,
	operationId: null,
	paused: false,
	soloAwake: false,
	trialIndicator: false,
}
let runtime: SdkRuntimeState = EMPTY_RUNTIME
// Serializes the `reset()` calls a quick start/end of a Sortie could otherwise interleave.
let configChain: Promise<void> = Promise.resolve()
// iOS only: the once-a-minute position request while a Sortie keeps the SDK awake.
let awakeFixTimer: ReturnType<typeof setTimeout> | null = null

function detachSubscriptions(): void {
	locationSubscription?.remove()
	locationSubscription = null
	heartbeatSubscription?.remove()
	heartbeatSubscription = null
	connectivitySubscription?.remove()
	connectivitySubscription = null
	motionSubscription?.remove()
	motionSubscription = null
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

// iOS has no time-based interval: while a Sortie keeps the SDK awake, ask
// for one position a minute. The SDK persists it and the native uploader sends it like any
// other. With `pausesLocationUpdatesAutomatically: false` iOS keeps the app running in the
// background, which is what lets this JS timer fire there (not on Android, see sdk-config).
//
// Deliberately NOT `useIntervalWhenActive`: that helper stops in the background, and
// the background is the whole point here. A chain of one-shot timeouts rather than a
// `setInterval`, bounded to the Sortie: it ends with the Sortie, a sign-out or a departure,
// and skips its fix during a Pause.
function syncAwakeFixTimer(): void {
	const wanted = runtime.soloAwake && Platform.OS === 'ios'
	if (wanted && !awakeFixTimer) {
		const tick = () => {
			if (!acquisitionPaused && nativeStartRequested) {
				BackgroundGeolocation.getCurrentPosition({ persist: true }).catch((error: unknown) =>
					console.warn('[transistorsoftProvider] awake fix error', error),
				)
			}
			awakeFixTimer = setTimeout(tick, SOLO_AWAKE_FIX_INTERVAL_MS)
		}
		awakeFixTimer = setTimeout(tick, SOLO_AWAKE_FIX_INTERVAL_MS)
	} else if (!wanted && awakeFixTimer) {
		clearTimeout(awakeFixTimer)
		awakeFixTimer = null
	}
}

// The SDK starts every session *stationary* and only leaves that state on motion;
// with stop detection off it would then stay stationary forever on a phone set down at the
// start. `changePace(true)` is the vendor's documented way in ("Start workout").
async function applyAwakeState(): Promise<void> {
	syncAwakeFixTimer()
	if (!runtime.soloAwake || acquisitionPaused) return
	const state = await BackgroundGeolocation.getState()
	if (state.enabled && !state.isMoving) await BackgroundGeolocation.changePace(true)
}

// re-applies the whole literal, as a cold start does. `reset()` rather than
// `setConfig()` so that leaving the awake mode restores the SDK's own defaults for what the
// overlay set, instead of guessing them (iOS documents none for
// `pausesLocationUpdatesAutomatically`).
function applyRuntimeConfig(): Promise<void> {
	configChain = configChain
		.then(async () => {
			await BackgroundGeolocation.reset(buildSdkConfig(runtime))
			await applyAwakeState()
		})
		.catch((error: unknown) => console.warn('[transistorsoftProvider] reset failed', error))
	return configChain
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
// Exportée pour que headless-task.ts applique exactement la même lecture à
// l'événement headless `http` (mêmes champs `success`/`responseText`, source unique).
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

// Subscribed once to `BackgroundGeolocation.onHttp`, in `ensureReady()`.
function handleSyncHttpEvent(event: HttpEvent): void {
	// The Liaison ("does the exchange really work?") used to be fed by the
	// send outcomes of `position-report.ts`. That code is gone, so it is wired here to
	// its exact replacement: position uploads stay the free, permanent heartbeat
	// of the Liaison. The HTTP outcome is what counts: a batch ignored during a Pause still proves
	// the network round trip works, which is the question asked.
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

// Resolves to whether the plugin was already tracking at readiness time —
// `app.stopOnTerminate: false` means `ready()` auto-resumes tracking from a
// previous session on its own, so a naive unconditional `start()` call right
// after races against that auto-resume's own in-flight native start and throws
// "Waiting for previous start action to complete". Confirmed against a real
// device run: force-killing and relaunching the app (not a clean `stop()`)
// reproduces this. `start()` now re-reads that state live via
// `getState()` instead of trusting this resolved value, which is memoized for
// the whole process lifetime and goes stale after any stop()/start() cycle.
function ensureReady(): Promise<boolean> {
	if (!readyPromise) {
		// `logger` is only included when field debug logging is on
		// (undefined otherwise), so the SDK's own default log level/volume is
		// left untouched for everyone else. Verbose native logging is what
		// surfaces the SDK's own license-validation lines (no dedicated JS
		// query API exists for that state), read via `logger.getLog()` — see
		// debug-log.ts and ProfileScreen's export action.
		// The sync fields are READ from storage before `ready()` (see
		// `loadPersistedSyncConfig`). The SDK notification's channel is created first.
		readyPromise = ensureServiceNotificationChannel()
			.then(loadPersistedSyncConfig)
			.then((sync) => {
				// Seed the module's own Pause bit from the same
				// persisted source `http.autoSync` below already reads, so the very first
				// `requestNativeStart()` this process makes (a screen mounting before any
				// explicit pause/resume gesture has run) already knows not to start
				// acquisition back up if the last known state was Paused.
				acquisitionPaused = sync.paused
				runtime = sync
				// `reset: true` makes `ready()` apply this config on every launch instead of
				// the one the SDK persisted natively from a previous run (which is how a device
				// kept showing the SDK's `[CHANGEME]` placeholder in the Android
				// background-permission dialog). The runtime-mutable fields are
				// rehydrated from storage above rather than lost. So is the Sortie en
				// solo: a cold start in the middle of one comes back awake.
				return BackgroundGeolocation.ready({ reset: true, ...buildSdkConfig(sync) })
			})
			.then(async (state) => {
				await applyAwakeState().catch((error: unknown) =>
					console.warn('[transistorsoftProvider] awake start failed', error),
				)
				// Reads back whatever's already in the native log at this point (this
				// very `ready()` call is the startup event whose license validation
				// we're summarizing) rather than waiting for a later export — an
				// explicit verdict written into the log itself, not a pointer asking
				// the tester to go find and interpret a native log line on their own.
				if (isFieldDebugLoggingEnabled()) {
					const startupLog = await getFieldDebugLog()
					fieldDebugLog(
						`BackgroundGeolocation prêt (enabled=${state.enabled}) — ${summarizeLicenseStatus(startupLog)}`,
					)
				}
				// La remontée devenant native, le journal de terrain est le
				// SEUL endroit où l'on voit encore ce que l'appareil envoie et ce que le
				// serveur en fait : plus aucun code JS n'est sur le chemin d'envoi. Abonné une
				// fois ici (pas par appelant), et silencieux tant que le journal verbeux de
				// position n'est pas activé.
				BackgroundGeolocation.onHttp(handleSyncHttpEvent)
				return state.enabled
			})
	}
	return readyPromise
}

// The single decision of "should this process ask the native
// side to start", shared by `start()`'s own mount-time attempt below and
// `resumeAcquisition()`'s explicit one. `acquisitionPaused` is what's new here: a Pause in
// force must never be undone by a screen merely mounting — see the module-level comment
// on that flag.
async function requestNativeStart(): Promise<void> {
	if (nativeStartRequested) return
	if (acquisitionPaused) return
	nativeStartRequested = true
	// Read the *live* enabled state rather than `ensureReady()`'s resolved value: that
	// value is memoized for the whole process lifetime, so it is a snapshot of the very
	// first launch and would be stale after any stop()/start() cycle — exactly the
	// sequence of a sign-out (sign-out, then a new session starting tracking again) and
	// of a Pause followed by a resume.
	const state = await BackgroundGeolocation.getState()
	if (!state.enabled) await BackgroundGeolocation.start()
	await applyAwakeState()
}

// The SDK's `-1` "unavailable" sentinel and its 0.0–1.0 battery fraction are both
// translated by `@faufil/domain`'s `sdkSensorValueOrNull`/`sdkBatteryLevelPercent`, imported
// above. They used to be local helpers, moved to the domain package because
// apps/api's `/api/v1/position` ingestion has to apply the exact same two rules
// to the exact same SDK payload, and hand-redriving them there got both wrong.

// The "this device can't do it" answer, shared by the iOS short-circuit and the
// vendor's own rejection when a manufacturer/model has no such settings screen.
const BATTERY_OPTIMIZATION_UNAVAILABLE: BatteryOptimizationStatus = {
	available: false,
	exempt: false,
	seen: false,
	lastSeenAt: null,
}

// The SDK's `DeviceSettingsRequest.lastSeenAt` is typed `Date` but only *becomes*
// one in its JS bridge when the persisted native timestamp is greater than zero; it stays
// the raw `0` when the screen was never shown. Narrowed here rather than trusted, so
// "never seen" reads as `null` instead of a 1970 date.
function lastSeenAtOrNull(value: unknown): Date | null {
	return value instanceof Date ? value : null
}

// Exported so headless-task.ts (no React tree, so it can't reuse the
// `start()` callback below) can build the exact same `LocationReading` shape
// from a headless `location`/`heartbeat` event's raw `Location` payload.
export function toReading(location: Location) {
	return {
		lat: location.coords.latitude,
		lon: location.coords.longitude,
		accuracy: location.coords.accuracy,
		heading: sdkSensorValueOrNull(location.coords.heading),
		speed: sdkSensorValueOrNull(location.coords.speed),
		batteryLevel: sdkBatteryLevelPercent(location.battery?.level),
		capturedAt: new Date(location.timestamp),
	}
}

// Shared by `requestPermission()` (prompts, then reads the answer) and
// `getPermissionState()` (never prompts, just reads) below — both resolve the
// same native `AuthorizationStatus` down to the same two-value contract this
// app actually branches on. Typed as a plain `number` rather than the
// `AuthorizationStatus` union itself: `requestPermission()` and
// `getProviderState().status` resolve it through two different declaration
// paths in the vendor's own types (the flat legacy `declarations/` ambient
// module vs. the newer `@transistorsoft/background-geolocation-types`
// package) that don't agree on the exact literal type — see this file's own
// opening comment on the package's types being unreliable.
function toPermissionState(status: number): 'granted' | 'denied' {
	const { AuthorizationStatus } = BackgroundGeolocation
	return status === AuthorizationStatus.Always || status === AuthorizationStatus.WhenInUse
		? 'granted'
		: 'denied'
}

export const transistorsoftProvider: LocationProvider = {
	// The native side REJECTS on a refusal (Java `onFailure`/ObjC equivalent)
	// instead of resolving a 'denied' status like `getProviderState()` does; a real
	// device run confirmed it (`Error: Permission request failed with status: 2`).
	// Left uncaught, this rejection had nowhere to land — the permission state stayed
	// stuck on 'checking' forever and logcat carried a bare unhandled rejection. Since
	// a refusal is exactly as final an answer as a resolved 'denied' would have been,
	// it maps to the same state; the caller doesn't need to know which shape the SDK
	// used to say so.
	async requestPermission() {
		try {
			const status = await BackgroundGeolocation.requestPermission()
			return toPermissionState(status)
		} catch (error) {
			console.warn('[transistorsoftProvider] requestPermission rejected', error)
			return 'denied'
		}
	},

	// `getProviderState()` is a plain native read (no OS
	// prompt, unlike `requestPermission()` above): it's what backs `onProviderChange`
	// (the SDK's own live authorization/location-services event), just called
	// on-demand instead of subscribed. This is what lets the foreground-return
	// re-check discover a permission granted in Settings without ever re-asking.
	async getPermissionState() {
		const { status } = await BackgroundGeolocation.getProviderState()
		return toPermissionState(status)
	},

	// Idempotent towards the *native* start, but it always (re)attaches the
	// JS subscriptions. The old `if (started) return` guard covered both at once,
	// so after an Activity destroy/recreate that left the JS process alive (module
	// state survives, `started` still true) a remount's `start()` returned
	// immediately: the subscriptions the unmount removed were never restored and
	// the foreground path stayed mute for the rest of the process's life.
	start(onLocation) {
		attachGeneration += 1
		const generation = attachGeneration
		// A previous caller's subscriptions would otherwise stay live alongside the
		// new ones, and a single native fix would be reported twice.
		detachSubscriptions()

		void ensureReady()
			.then(async () => {
				if (generation !== attachGeneration) return
				locationSubscription = BackgroundGeolocation.onLocation(
					(location) => {
						const reading = toReading(location)
						fieldDebugLogReading('location', reading)
						onLocation(reading)
					},
					(error) => console.warn('[transistorsoftProvider] onLocation error', error),
				)
				heartbeatSubscription = BackgroundGeolocation.onHeartbeat((event) => {
					const reading = toReading(event.location)
					fieldDebugLogReading('heartbeat', reading)
					onLocation(reading)
					// The foreground half of the Journal heartbeat line. Its twin lives in
					// headless-task.ts, for when the OS has killed this process — between them
					// the cadence is the same whether the app is alive or not, which is the
					// point: an operator reading the Journal cannot tell, and should not have to.
					void reportDeviceEvent('FIELD_DEVICE_HEARTBEAT', reading)
				})
				// The SDK's own stationary/moving transitions — the state that decides whether
				// `onLocation` streams at all, and therefore the most useful thing to explain a
				// quiet stretch in the trace.
				motionSubscription = BackgroundGeolocation.onMotionChange((event) => {
					void reportDeviceEvent(
						event.isMoving ? 'FIELD_MOTION_STARTED' : 'FIELD_MOTION_STOPPED',
						toReading(event.location),
					)
				})
				// Asymmetric on purpose, and it cannot be otherwise: `FIELD_CONNECTIVITY_LOST`
				// is fired at precisely the moment the device has no network to report it over,
				// so it is attempted (a partial outage — DNS, captive portal — does get through)
				// but usually lost. `FIELD_CONNECTIVITY_RESTORED` is the one that reliably lands.
				// Making LOST reliable would mean queueing it for replay on restore, which the
				// Journal's "ordered account of what happened" contract argues against.
				connectivitySubscription = BackgroundGeolocation.onConnectivityChange((event) => {
					void reportDeviceEvent(
						event.connected ? 'FIELD_CONNECTIVITY_RESTORED' : 'FIELD_CONNECTIVITY_LOST',
					)
				})
				// The native-start decision itself moved to `requestNativeStart()`,
				// shared with `resumeAcquisition()`, so both consult `acquisitionPaused`
				// through the same gate rather than two copies that could drift.
				await requestNativeStart()
			})
			.catch((error: unknown) => {
				// Never leave this as an unhandled rejection: `start()` is called from a
				// React effect that can't await it, and an SDK error here (a native start
				// racing another, readiness failing) would otherwise surface as a bare
				// unhandled promise rejection with no context. Release the flag too, so a
				// later `start()` can retry rather than believing tracking is already up —
				// the live `getState()` check above makes that retry safe.
				nativeStartRequested = false
				console.warn('[transistorsoftProvider] start error', error)
			})

		// Detach, NOT stop: the native SDK keeps capturing and the headless task
		// (index.js → headless-task.ts) takes over delivery while no JS listener
		// is attached. Guarded on the generation so a stale detach — e.g. an old
		// effect cleanup running after a newer `start()` — can't tear down the
		// subscriptions the newer caller just installed.
		return () => {
			if (generation !== attachGeneration) return
			attachGeneration += 1
			detachSubscriptions()
		}
	},

	// The runtime half of the native sync config. `ensureReady()` seeds
	// these three from persisted storage at every cold start (see
	// `loadPersistedSyncConfig`); this is what keeps them current afterwards, when the
	// session token or the Assignment changes while the app is running.
	//
	// The two halves are not redundant: seeding covers "no JS ran yet", this covers "JS is
	// running and something changed". Dropping either one once left an
	// SDK holding `autoSync` and no URL.
	//
	// On token lifetime specifically (an open question once): Better
	// Auth issues an opaque 7-day session token and rolls its expiry forward by another 7
	// days on every `getSession`, keeping the SAME token string — and the ingestion route
	// calls `getSession` on every batch. A device that syncs at all therefore never
	// needs a token refresh, and the SDK's `authorization`/`refreshUrl` machinery (JWT
	// strategy, FORM endpoint, access/refresh pair) buys nothing Better Auth models here.
	// The residual case is a device that goes 7 full days without a single successful
	// sync; its queued positions are long gone by then anyway under `maxDaysToPersist`,
	// and the recovery is simply this method firing when the app is next opened.
	async updateSyncConfig({ url, token, operationId, paused }) {
		await ensureReady()
		runtime = { ...runtime, url, token, operationId, paused }
		await BackgroundGeolocation.setConfig({
			// `autoSync` porte ici le garde de Pause en meilleur effort.
			// Il n'est PAS la garantie : il ne s'applique que si le thread JS tourne, et
			// c'est précisément ce sur quoi on ne peut pas compter. Ce qui garantit qu'une
			// Pause ne laisse aucune trace, c'est le serveur, qui n'enregistre ni ne
			// diffuse. Couper ici économise batterie et
			// réseau, et referme la fenêtre dans le cas nominal.
			http: { url, headers: { Authorization: `Bearer ${token}` }, autoSync: !paused },
			persistence: { extras: { operationId } },
		})
		if (isFieldDebugLoggingEnabled()) {
			fieldDebugLog(
				`Config de sync native mise à jour (opération ${operationId}, envoi ${paused ? 'suspendu' : 'actif'})`,
			)
		}
	},

	// « le serveur a retenu ce lot », et non « la requête a abouti ».
	// La distinction est tout l'objet de `acceptedCount` : un lot ignoré
	// répond 2xx, donc s'abonner à `event.success` ferait avancer la marque « dernière
	// transmission » pendant une Pause.
	onReportAccepted(listener) {
		const subscription = BackgroundGeolocation.onHttp((event) => {
			if (!event.success) return
			if (acceptedCount(event.responseText) === 0) return
			listener(new Date())
		})
		return () => subscription.remove()
	},

	// The Operation picker's one honest question: is the SDK even started.
	// Deliberately *not* behind `ensureReady()`, same reasoning as `diagnostics.readState()`
	// below: "is the SDK even configured yet" is one of the answers this exists to give,
	// and forcing readiness first would hide the one case (never configured on this
	// device) that most needs to read as "not tracking".
	async isTracking() {
		const state = await BackgroundGeolocation.getState()
		return Boolean(state.enabled)
	},

	// The native SQLite queue's own record count: how many captures haven't yet
	// gotten a 2xx. Deliberately *not* behind `ensureReady()`, same reasoning as
	// `isTracking()` above — a never-configured SDK genuinely has an empty queue, that's
	// not a reason to force a `ready({reset: true})` just to answer this. Cross-platform
	// (`BackgroundGeolocation.getCount()` exists natively on both iOS and Android), unlike
	// the headless `http` event this complements, which is Android-only.
	async getPendingRecordCount() {
		return await BackgroundGeolocation.getCount()
	},

	// The real ending. Only the three deliberate terminations in stop-tracking.ts
	// call this — never a React lifecycle cleanup (that is what start()'s returned
	// detach is for): a remount must never stop tracking.
	stop() {
		attachGeneration += 1
		nativeStartRequested = false
		detachSubscriptions()
		void BackgroundGeolocation.stop()
		// A sign-out or a departure ends the Sortie's hold on the SDK too: the next
		// session in this process starts from the usual settings.
		if (runtime.soloAwake || runtime.trialIndicator) {
			runtime = { ...runtime, soloAwake: false, trialIndicator: false }
			void applyRuntimeConfig()
		}
	},

	// The trial Operation's location mark (iOS). Only a change re-applies the config.
	// Unchanged or Android: nothing (no SDK start outside a trial). `ensureReady()` reseeds.
	async setTrialIndicator(on) {
		if (runtime.trialIndicator === on || Platform.OS !== 'ios') return
		await ensureReady()
		if (runtime.trialIndicator === on) return
		runtime = { ...runtime, trialIndicator: on }
		await applyRuntimeConfig()
	},

	// Awake while a Sortie en solo runs on this phone, usual settings
	// otherwise. Only a change re-applies the config.
	async setSoloOutingAwake(awake) {
		await ensureReady()
		if (runtime.soloAwake === awake) return
		runtime = { ...runtime, soloAwake: awake }
		if (isFieldDebugLoggingEnabled()) {
			fieldDebugLog(
				awake ? 'Sortie en solo : suivi tenu éveillé' : 'Sortie en solo : suivi habituel',
			)
		}
		await applyRuntimeConfig()
	},

	// Pause's real mechanism. Unlike `stop()` above this is
	// NOT a real ending: it deliberately leaves the JS subscriptions `start()` attached
	// alone (they simply go quiet — nothing native fires while stopped — and are ready to
	// receive again the moment `resumeAcquisition()` restarts the native side), so it
	// never needs the `onLocation` callback only the original `start()` caller holds.
	// `nativeStartRequested` is reset for the same reason `stop()` resets it: so a later
	// `resumeAcquisition()` genuinely asks the native side again rather than believing
	// it's already running.
	pauseAcquisition() {
		acquisitionPaused = true
		nativeStartRequested = false
		void BackgroundGeolocation.stop()
	},

	// The counterpart. Bypasses `requestNativeStart()`'s
	// `acquisitionPaused`/`nativeStartRequested` gate on purpose: this IS the explicit ask
	// that gate exists to distinguish from a screen merely mounting.
	async resumeAcquisition() {
		await ensureReady()
		acquisitionPaused = false
		nativeStartRequested = true
		try {
			const state = await BackgroundGeolocation.getState()
			if (!state.enabled) await BackgroundGeolocation.start()
			await applyAwakeState()
		} catch (error) {
			// The same native refusal `requestPermission()` above can hit: `start()`
			// rejects with "Permission denied" when asked to run without it (the second
			// unhandled rejection the real device trace showed). Called fire-and-forget
			// (`void resumeAcquisition()` in usePositionTracking.ts), so never leave this
			// uncaught; reset the flag so a later resume (permission granted afterwards)
			// genuinely retries instead of believing it's already running.
			nativeStartRequested = false
			console.warn('[transistorsoftProvider] resumeAcquisition error', error)
		}
	},

	// The local-wipe's SDK-residue step. Deliberately NOT
	// behind `ensureReady()`: unlike every other method here, this runs as part of an
	// erasure the caller (`wipe-local-data.ts`) wants to complete regardless of whether
	// the SDK is even configured, and `ensureReady()` would call `ready({reset: true})`
	// on a phone that may be mid-wipe for the opposite reason (e.g. a `SESSION_REVOKED`
	// response with no prior session in this process). Both native calls run
	// independently — a failure in one (a device that has never captured a location,
	// say) must not skip the other — and neither is rethrown: this method's caller
	// decides how a failure here is reported (see `WipeLocalDataDeps.onError`), not this
	// provider.
	async wipeResidualData() {
		try {
			await BackgroundGeolocation.destroyLocations()
		} catch (error) {
			console.warn('[transistorsoftProvider] destroyLocations failed', error)
		}
		try {
			await BackgroundGeolocation.logger.destroyLog()
		} catch (error) {
			console.warn('[transistorsoftProvider] logger.destroyLog failed', error)
		}
	},

	async getCurrentLocation() {
		await ensureReady()
		try {
			const location = await BackgroundGeolocation.getCurrentPosition()
			return toReading(location)
		} catch (error) {
			console.warn('[transistorsoftProvider] getCurrentPosition error', error)
			throw error
		}
	},

	// Three SDK calls this provider did not surface.
	// Without them the position pipeline is only verifiable on a real phone, outdoors,
	// walking: on emulator and simulator the SDK never leaves *stationary*, because it
	// only does so on the accelerometer. `adb emu geo fix` moves the OS's coordinate
	// but the SDK emits nothing, so `onLocation` never fires and the map shows
	// "Localisation en cours…" forever.
	diagnostics: {
		async setForcedMoving(isMoving) {
			await ensureReady()
			// The vendor's documented escape hatch: flips the motion state directly,
			// which starts the `distanceFilter`-driven `onLocation` stream.
			const state = await BackgroundGeolocation.changePace(isMoving)
			return { enabled: Boolean(state.enabled), isMoving: Boolean(state.isMoving) }
		},

		async readState() {
			// Deliberately *not* behind `ensureReady()`: "is the SDK even configured
			// yet" is one of the answers this is here to give, and forcing readiness
			// first would hide it.
			const state = await BackgroundGeolocation.getState()
			return { enabled: Boolean(state.enabled), isMoving: Boolean(state.isMoving) }
		},

		onStateChange(listener) {
			const subscription = BackgroundGeolocation.onMotionChange((event) => {
				listener({
					// `onMotionChange` reports the transition itself; `enabled` is implied
					// — nothing transitions while stopped.
					enabled: true,
					isMoving: Boolean(event.isMoving),
				})
			})
			return () => subscription.remove()
		},
	},

	// The vendor's own DeviceSettings API rather than a hand-rolled
	// ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS intent. Deliberately *not* wired into
	// startup: the vendor is explicit that the SDK performs normally with battery
	// optimizations in most cases, that the exemption should only be requested as a last
	// resort, and that it makes the app consume much more power. Everything here is
	// inert until the tester deliberately opens the diagnostics disclosure and acts.
	batteryOptimization: {
		async readStatus() {
			// The SDK's iOS implementation resolves `isIgnoringBatteryOptimizations()`
			// to a hard-coded `false` and rejects both settings calls with "No iOS
			// Implementation" — so without this guard iOS would look exactly like an
			// un-exempted Android device and be offered an action that cannot exist.
			if (Platform.OS !== 'android') return BATTERY_OPTIMIZATION_UNAVAILABLE
			const exempt = await BackgroundGeolocation.deviceSettings.isIgnoringBatteryOptimizations()
			try {
				// Read-only despite the name: this only builds the intent and reads the
				// SDK's persisted "already shown" timestamp. `show()` below is what
				// actually redirects and what writes that timestamp.
				const request = await BackgroundGeolocation.deviceSettings.showIgnoreBatteryOptimizations()
				return {
					available: true,
					exempt,
					seen: Boolean(request.seen),
					lastSeenAt: lastSeenAtOrNull(request.lastSeenAt),
				}
			} catch (error) {
				// Not a failure worth surfacing: per the vendor, a given
				// manufacturer/model/OS version may simply not implement this screen
				// (the promise rejects), which is a legitimate "nothing to offer here".
				console.warn('[transistorsoftProvider] battery optimization screen unavailable', error)
				return { ...BATTERY_OPTIMIZATION_UNAVAILABLE, exempt }
			}
		},

		async openSettings() {
			// Re-requested rather than threaded through from `readStatus`: `show()` needs
			// the vendor's own request object, and keeping it inside this module is what
			// lets BatteryOptimizationStatus stay a plain snapshot no caller has to
			// import the SDK to build.
			const request = await BackgroundGeolocation.deviceSettings.showIgnoreBatteryOptimizations()
			await BackgroundGeolocation.deviceSettings.show(request)
		},
	},
}
