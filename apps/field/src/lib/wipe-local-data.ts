// The single door every local-erasure path (the settings
// button, a `SESSION_REVOKED` response, and sign-out — see useSignOut.ts) goes through.
//
// Trap this exists to close: an erasure that only sweeps AsyncStorage leaves the
// residual stores below untouched, the unsent position queue among them — the exact
// inverse of what "effacement local" promises. Each of those lives outside the plain
// AsyncStorage sweep, for its own reason:
//   - the Transistorsoft SDK's own SQLite location table and native log
//     (destroySdkResidue — see `LocationProvider.wipeResidualData`, which owns both
//     native calls as one step: they always travel together, and isolating a failure in
//     one from the other is that method's job, not this orchestrator's),
//   - the offline MapLibre tile-pack database (resetOfflineMapPacks), whose pack
//     metadata carries the Operation's name and geographic extent in clear text,
//   - the Keychain-cached session (clearKeychainSession),
//   - the field write outbox's own module-level cache (resetOutbox): its
//     persisted copy lives in AsyncStorage like everything `clearStorageKeys` sweeps,
//     but `poi-outbox-store.ts` also keeps it in process memory, guarded by a
//     load-once-per-lifetime flag that survives `clearStorageKeys` untouched — a wipe
//     that skipped this step would leave the *next* account signed into this phone
//     reading the previous one's still-cached queue instead of the disk this step just
//     emptied.
// `clearStorageKeys` covers what actually is in AsyncStorage — the keys named in
// `local-wipe-storage-keys.ts`, everything except the two deployment-configuration
// survivors (server profile, language).
//
// Pure/DI on purpose, same precedent as sign-out.ts's `SignOutDeps`: every step is a
// native call or a Keychain/AsyncStorage round trip, none of which run under Jest, so
// this file only orchestrates order and failure isolation — the seam a test can assert
// against without a device.
export interface WipeLocalDataDeps {
	// Ends tracking first — see the ordering rule below.
	stopTracking: () => Promise<void>
	destroySdkResidue: () => Promise<void>
	resetOfflineMapPacks: () => Promise<void>
	clearKeychainSession: () => Promise<void>
	clearStorageKeys: () => Promise<void>
	// Run after `clearStorageKeys`: it resets the in-memory half of the outbox
	// module, and doing that before the persisted key is actually removed would only
	// matter if something raced in a `loadPersistedPoiOutbox()` between the two steps,
	// which nothing here does — but keeping this last matches the dependency order for
	// anyone reading it later.
	resetOutbox: () => Promise<void>
	onError?: (step: string, error: unknown) => void
}

type WipeStep = Exclude<keyof WipeLocalDataDeps, 'onError'>

const STEPS: Array<WipeStep> = [
	'stopTracking',
	'destroySdkResidue',
	'resetOfflineMapPacks',
	'clearKeychainSession',
	'clearStorageKeys',
	'resetOutbox',
]

// Every step runs, even if an earlier one throws — a phone that failed to reset its
// offline map database must still have its Keychain and AsyncStorage wiped rather than
// stopping halfway through an irreversible erasure. Each failure is reported through
// `onError`, never rethrown: there is no caller for whom "the wipe partially failed" is
// better answered by an unhandled rejection than by best-effort completion.
export async function wipeLocalData(deps: WipeLocalDataDeps): Promise<void> {
	// Stopping tracking comes first for a reason: destroying the SDK's location
	// table while it is still capturing would leave the foreground service repopulating
	// the very table this function just emptied.
	for (const step of STEPS) {
		try {
			await deps[step]()
		} catch (error) {
			deps.onError?.(step, error)
		}
	}
}
