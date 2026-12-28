export interface LocationReading {
	lat: number
	lon: number
	accuracy: number
	heading: number | null
	speed: number | null
	// "Votre téléphone" card's battery %. Null when a provider can't source
	// it (e.g. the foreground-only fallback has no battery API of its own).
	batteryLevel: number | null
	capturedAt: Date
}

// Each provider owns its own emission policy (distance filter, heartbeat,
// motion-detection...) — callers never see that, only a stream of readings.
export interface LocationProvider {
	requestPermission(): Promise<'granted' | 'denied'>
	// A PASSIVE read of the current authorization state,
	// never triggering the OS prompt: `requestPermission()` above is a one-time ask,
	// this is what the foreground-return re-check calls instead once that ask has
	// already happened once. Re-asking on every foreground return would be both
	// annoying and contrary to the 5.1.5 guideline this ADR exists to satisfy.
	getPermissionState(): Promise<'granted' | 'denied'>
	// Returns a **detach** function that removes this caller's JS
	// subscriptions ONLY, leaving whatever native/background tracking the
	// provider set up running. That split is the whole point: React unmounting
	// (a tab teardown, or Android destroying the Activity when the app is swiped
	// from the recents list) must not be able to end the tracking the user
	// consented to — it only means "this JS listener is going away". Anything
	// that genuinely ends tracking calls `stop()` instead, and only from the
	// three deliberate endings listed there.
	//
	// Calling `start()` again is safe and re-attaches the JS subscriptions
	// without restarting the native side (see the transistorsoft provider) —
	// required because an Activity can be destroyed and recreated without the JS
	// process ever dying, so a remount must be able to re-attach to tracking
	// that never stopped.
	start(onLocation: (reading: LocationReading) => void): () => void
	// Ends tracking for real — native side included. Never call this from a
	// React lifecycle cleanup; see `stop-tracking.ts` for who is allowed to.
	stop(): void
	// Destroys this provider's own residual location data: the
	// unsent position queue and the native diagnostic log, neither of which lives in
	// AsyncStorage (see `wipe-local-data.ts`'s header comment on the trap that misses).
	// Required, not optional like `diagnostics`/`batteryOptimization` above — a provider
	// that cannot destroy its own residue cannot honour the local-wipe promise at
	// all, which is not a degraded mode this interface should quietly allow.
	wipeResidualData(): Promise<void>
	// One-shot request for the freshest possible fix, bypassing whatever
	// streaming/motion/heartbeat policy start() already set up.
	getCurrentLocation(): Promise<LocationReading>
	// The one production-path read of "is the SDK actually running right now",
	// backing the Operation picker's transmission badge. Deliberately REQUIRED and kept
	// separate from the optional `diagnostics` surface below rather than promoting
	// `diagnostics.readState()` itself: this is a narrower, always-available fact (just
	// the running/stopped bit), and keeping it apart means `diagnostics` can stay
	// exactly what its own comment says it is — a screen-only surface nothing on the
	// production path calls.
	isTracking(): Promise<boolean>
	// The diagnostics surface. On an emulator or simulator the SDK stays
	// *stationary* forever: it only leaves that state on the accelerometer, which no
	// virtual device simulates, so `onLocation` never fires and every position
	// investigation has required an actual walk outdoors. These three make the pipeline
	// exercisable on a desk.
	//
	// Still optional rather than mandatory: a caller that finds them absent must say "not
	// supported" instead of pretending. Nothing on the production path calls them.
	diagnostics?: LocationDiagnostics
	// Android's per-app "ignore battery optimizations" exemption, offered as a
	// last-resort action (see BatteryOptimizationSettings). Optional for the same reason
	// as `diagnostics`: there is no iOS equivalent, and a caller that finds it absent
	// offers nothing rather than guessing.
	batteryOptimization?: BatteryOptimizationSettings
	// Pushes the credentials and destination the provider's own native
	// uploader needs, so it can upload with no JS running at all. Called whenever the
	// session token, the active Operation, or the Pause state changes.
	//
	// Required: a provider that cannot honour this cannot deliver positions, and
	// failing to compile beats tracking silently forever.
	updateSyncConfig(config: SyncConfig): Promise<void>
	// Pause's real mechanism now: stops native acquisition
	// outright (no capture, no foreground service, no notification), rather than only the
	// upload half `updateSyncConfig`'s `paused` flag still gates as a best-effort
	// fallback for when no JS thread is running to call this at all (the
	// server-side guarantee, is unchanged). A plain local native call, no network — which
	// is why `usePositionTracking`'s `cutEmissionNow` can call it directly and
	// immediately, offline included (the same reasoning already applied to `autoSync`,
	// now applied here instead). Safe to call more than once, or when acquisition was
	// never started.
	pauseAcquisition(): void
	// The counterpart: relaunches native acquisition, paying
	// the SDK's own first-fix delay — the accepted cost of a resume being an explicit
	// gesture (décision 5), never automatic. Safe to call when acquisition is already
	// running.
	resumeAcquisition(): Promise<void>
	// While a Sortie en solo runs on this phone, keeps acquisition awake
	// (no stop detection, a fresh position at least every minute, even without moving),
	// at the cost of battery. `false` restores the usual settings. Survives a cold start:
	// the provider re-reads the stored Sortie itself. A Pause still stops acquisition.
	setSoloOutingAwake(awake: boolean): Promise<void>
	// In a trial Operation, iOS shows its location mark in the status bar while the
	// position is shared. `false` removes it (another Operation, a departure).
	setTrialIndicator(on: boolean): Promise<void>
	// Fires when the server confirmed it RETAINED a batch. Backs the
	// "last transmitted" mark, whose whole value is exposing a silence that grows.
	//
	// Deliberately not "an HTTP request succeeded": a definitive rejection
	// answers 2xx (a Pause, a missing Assignment), so a plain success would make the
	// chronometer tick through a Pause, a regression already shipped once. The provider
	// is responsible for reading the response body and only calling back on a real
	// acceptance.
	onReportAccepted(listener: (at: Date) => void): () => void
	// How many captured records the native side still hasn't gotten a 2xx for. A
	// LIVE native fact, immune to the JS-thread freeze that makes `lastReportedAt` stale
	// for reasons that have nothing to do with silence (the
	// uploader runs from native code precisely because the JS thread cannot be trusted to
	// run in the background). Read by `resolveActiveOperationStatus` to tell "the mark is
	// stale because nothing was watching" (queue empty despite the stale mark) apart from
	// "the mark is stale because delivery genuinely stalled" (records backing up).
	getPendingRecordCount(): Promise<number>
}

// The values the native uploader needs. Deliberately a whole config rather than
// separate setters: they are pushed together, and a partial update is never meaningful
// (a token without a URL, or an Operation without a token, uploads nothing).
export interface SyncConfig {
	url: string
	token: string
	operationId: string
	// Pause `unavailable`. Cutting the native uploader here is a
	// BEST-EFFORT optimisation, not the guarantee: it saves battery and network and closes
	// the window in the nominal case, but it only applies while the JS thread runs. The
	// guarantee that nothing is recorded or broadcast during a Pause is the server's, and
	// the client only narrows the window.
	paused: boolean
}

export interface LocationSdkState {
	// Is the SDK tracking at all?
	enabled: boolean
	// Does it believe the device is moving? The distinction the diagnostics screen
	// exists for: when nothing arrives, "the SDK is stopped", "it is running but thinks
	// it is still" and "it emits but the send fails" are three different bugs that used
	// to look identical.
	isMoving: boolean
}

export interface LocationDiagnostics {
	// Forces the SDK out of (or back into) the moving state without an accelerometer —
	// the vendor's own escape hatch for exactly this case. Never called automatically:
	// it is a deliberate act behind the diagnostics disclosure.
	setForcedMoving(isMoving: boolean): Promise<LocationSdkState>
	readState(): Promise<LocationSdkState>
	// Fires on every stationary ↔ moving transition, so the displayed state stays true
	// without polling. Returns its own unsubscribe.
	onStateChange(listener: (state: LocationSdkState) => void): () => void
}

// Everything a caller needs to decide whether to *offer* the Android battery
// optimization exemption. Deliberately a read-only snapshot with no SDK handle in it: the
// vendor's request object (`DeviceSettingsRequest`) stays inside the provider, so nothing
// outside it has to import the SDK to render this.
export interface BatteryOptimizationStatus {
	// Does this device implement the settings screen at all? Vendor/model dependent — the
	// SDK rejects rather than resolving when it can't build the intent, and offering a
	// button that can only fail would be worse than offering nothing.
	available: boolean
	// Is the app already exempted? False on iOS, where the SDK's own native
	// implementation resolves `false` unconditionally — hence the Android-only guard in
	// the provider rather than trusting this value alone.
	exempt: boolean
	// Has the system screen already been opened for this app at least once? Persisted
	// natively by the SDK (its own SharedPreferences timestamp, written by `show()` and
	// only read by the request call), so it survives app restarts and needs no storage of
	// ours. There is no way to know whether the user actually *granted* the exemption
	// while over there — `exempt` answers that separately.
	seen: boolean
	lastSeenAt: Date | null
}

export interface BatteryOptimizationSettings {
	// Read-only: safe to call on every screen mount. Notably it does NOT mark the screen
	// as seen — verified against the SDK's own Android implementation, where the request
	// call only *reads* the persisted timestamp and `show()` is what writes it.
	readStatus(): Promise<BatteryOptimizationStatus>
	// Redirects to the system screen. Only ever called from a deliberate user action
	// after they have been shown the trade-off — never automatically, per the vendor's
	// own "last resort" warning and because the exemption costs real battery.
	openSettings(): Promise<void>
}
