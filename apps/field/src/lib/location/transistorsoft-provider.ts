// Background-capable provider — survives Doze/App Nap via a persistent Android
// foreground service / iOS background location mode. Free in DEBUG
// builds with no license key; a production license is a separate future decision,
// not required to build or verify this provider.
//
// `ready()` is called by sdk-ready.ts: once at startup, and again on Android when the
// screen was destroyed while the process lived on, so the LocationProvider interface's
// `start()`/`stop()` stay simple and idempotent from the caller's side.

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
	type Location,
	type Subscription,
} from 'react-native-background-geolocation'

import { sdkBatteryLevelPercent, sdkSensorValueOrNull } from '@faufil/domain'
import { reportDeviceEvent } from '../device-event'

import { isFieldDebugLoggingEnabled } from '../field-debug'
import { fieldDebugLog, fieldDebugLogReading } from './debug-log'
import { logSoloReading, resetSoloReadingTrace } from './reading-trace'
import { SOLO_AWAKE_FIX_INTERVAL_MS, type SdkRuntimeState, buildSdkConfig } from './sdk-config'
import { EMPTY_RUNTIME, acceptedCount, createSdkReadiness } from './sdk-ready'

// headless-task.ts reads the `http` event exactly as the foreground listener does.
export { acceptedCount }
import type { BatteryOptimizationStatus, LocationProvider } from './types'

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

// Cold start: the module adopts the persisted Pause bit and runtime, so the very first
// `requestNativeStart()` (a screen mounting before any pause/resume gesture) already knows not
// to start acquisition back up. A recreated interface reuses the live state instead.
const readiness = createSdkReadiness({
	seeded(state) {
		acquisitionPaused = state.paused
		runtime = state
	},
	current: () => runtime,
	afterReady: applyAwakeState,
})
const { ensureReady } = readiness

// For the root component (index.js): its unmount and its mount in the same process.
export const sdkInterfaceLifecycle = {
	mounted: readiness.interfaceMounted,
	unmounted: readiness.interfaceUnmounted,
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

// Shared by `requestPermission()` (prompts) and `getPermissionState()` (only reads): the
// native `AuthorizationStatus` down to the two values this app branches on. A plain
// `number`, because the vendor's two declaration paths (legacy `declarations/` and
// `@transistorsoft/background-geolocation-types`) disagree on the literal type.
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
						if (runtime.soloAwake) logSoloReading(location, 'location')
						onLocation(reading)
					},
					(error) => console.warn('[transistorsoftProvider] onLocation error', error),
				)
				heartbeatSubscription = BackgroundGeolocation.onHeartbeat((event) => {
					const reading = toReading(event.location)
					fieldDebugLogReading('heartbeat', reading)
					if (runtime.soloAwake) logSoloReading(event.location, 'heartbeat')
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
		if (!awake) resetSoloReadingTrace()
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
