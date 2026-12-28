// The field diagnostic logging setting, persisted per device so a tester's choice
// survives a restart. Same plain-AsyncStorage precedent as map-preferences.ts (no secret
// involved, so no need for Keychain).
//
// **on by default**, the reverse of the first opt-in design. The 12/08/2026 outing produced
// two unexplained position silences that the always-on enriched log cannot
// account for: it does not see the native SDK's own decisions (stationary mode, motion
// detection, native heartbeat state). The verbose native log would have seen them, and it
// was off — because it was opt-in, and nobody opts in *before* the outage they cannot yet
// predict. A diagnostic that has to be switched on in advance is a diagnostic that is
// never on when it matters.
//
// The persisted value is loaded once at app startup (App.tsx) into the in-memory flag
// below, which is what the rest of the app actually reads — this keeps every call site
// synchronous, since AsyncStorage's own API is async and the location provider's `ready()`
// config (transistorsoft-provider.ts) needs a synchronous answer at the moment tracking
// starts. Toggling from ProfileScreen updates both: the in-memory flag takes effect
// immediately for JS-side event logging (lib/location/debug-log.ts), but the native SDK's
// own verbosity is only read once per app lifecycle in `ready()`, so that half needs a
// restart — documented on the toggle itself.
import AsyncStorage from '@react-native-async-storage/async-storage'

const FIELD_DEBUG_LOGGING_KEY = 'faufil-field-debug-logging'

// Three states, not two, and this is the whole point of the ticket's warning.
// "Never set" and "explicitly disabled" have to stay distinguishable in storage: if they
// collapse, flipping the default silently re-enables the feature for a tester who
// deliberately turned it off, which is the one outcome the change must not produce.
//
// Nothing new needs writing to storage for this — the existing encoding already carries
// the distinction (absent key vs. the literal `'false'`), it was simply never read that
// way. `raw === 'true'` treated absent and disabled identically because, with the old
// default, they *were* identical.
export type FieldDebugPreference = 'unset' | 'enabled' | 'disabled'

export function readFieldDebugPreference(raw: string | null): FieldDebugPreference {
	if (raw === 'true') return 'enabled'
	if (raw === 'false') return 'disabled'
	// Anything else — absent, or a value from some future/older encoding — is "the tester
	// never expressed a choice", which the default answers.
	return 'unset'
}

// The default lives here, in one named place, rather than as a bare literal at each
// branch: on-by-default is a deliberate decision about this value and nothing else.
export const FIELD_DEBUG_LOGGING_DEFAULT = true

export function resolveFieldDebugLogging(raw: string | null): boolean {
	const preference = readFieldDebugPreference(raw)
	if (preference === 'unset') return FIELD_DEBUG_LOGGING_DEFAULT
	return preference === 'enabled'
}

export async function loadStoredFieldDebugLogging(): Promise<boolean> {
	try {
		return resolveFieldDebugLogging(await AsyncStorage.getItem(FIELD_DEBUG_LOGGING_KEY))
	} catch {
		// Storage unreadable: fall back to the default rather than to `false`. A tester
		// whose storage is broken is exactly the tester whose device is worth logging.
		return FIELD_DEBUG_LOGGING_DEFAULT
	}
}

// Writes an explicit `'true'`/`'false'` and does not remove the key. That is what makes
// a deliberate opt-out durable across a later change of default.
export async function persistFieldDebugLogging(value: boolean): Promise<void> {
	await AsyncStorage.setItem(FIELD_DEBUG_LOGGING_KEY, String(value))
}

let debugLoggingEnabled = FIELD_DEBUG_LOGGING_DEFAULT

export function setFieldDebugLoggingEnabled(value: boolean): void {
	debugLoggingEnabled = value
}

export function isFieldDebugLoggingEnabled(): boolean {
	return debugLoggingEnabled
}
