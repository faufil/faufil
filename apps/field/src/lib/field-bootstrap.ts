import { loadActiveOperationId } from './active-operation'
import { loadCachedToken } from './auth-client'
import { loadPersistedDiagnosticLog, logDiagnosticEvent } from './diagnostic-log'
import { FIELD_DEBUG_LOGGING_DEFAULT, loadStoredFieldDebugLogging } from './field-debug'
import { DEFAULT_LANGUAGE, type Language, loadStoredLanguage } from './language'
import { clearLegacyNavisStorage } from './legacy-navis-storage'
import { type PendingJoinLink, loadPendingJoinLink } from './pending-join-link'
import { type StoredServerSelection, defaultSelection, loadStoredSelection } from './server-profile'
import {
	DEFAULT_THEME_PREFERENCE,
	type ThemePreference,
	loadStoredThemePreference,
} from './theme-preference'
import { withTimeoutFallback } from './with-timeout'

// Keychain/AsyncStorage reads are normally sub-100ms; this is generous
// headroom for a slow/degraded device while staying well short of the "stuck
// for minutes" a hung read produced before this ticket. Bounds every read
// `runFieldBootstrap` waits on, so a single stuck read can no longer strand
// the app on the splash screen (App.tsx's `tokenLoaded` gate) indefinitely.
export const BOOTSTRAP_READ_TIMEOUT_MS = 5_000

export interface FieldBootstrapResult {
	fieldDebugLogging: boolean
	selection: StoredServerSelection
	language: Language
	themePreference: ThemePreference
	pendingJoinLink: PendingJoinLink | null
	activeOperationId: string | null
}

function logBootstrapFailure(
	label: string,
	reason: unknown,
	timedOut: boolean,
	timeoutMs: number,
): void {
	const detail = timedOut
		? `timed out after ${timeoutMs} ms`
		: reason instanceof Error
			? reason.message
			: String(reason)
	logDiagnosticEvent('error', `bootstrap: ${label} failed (${detail}) — falling back to default`)
}

// Everything App.tsx needs before it can leave the splash screen, read in parallel.
// Each read is bounded by `timeoutMs` and never rejects (`withTimeoutFallback`
// resolves with a safe default and logs the failure): one read that hangs can no longer
// keep the whole app waiting. The loaders already swallow their own storage errors; this
// is the backstop for a read that never settles at all.
export async function runFieldBootstrap(
	timeoutMs = BOOTSTRAP_READ_TIMEOUT_MS,
): Promise<FieldBootstrapResult> {
	const read = <T>(label: string, promise: Promise<T>, fallback: T) =>
		withTimeoutFallback(promise, timeoutMs, fallback, (reason, timedOut) =>
			logBootstrapFailure(label, reason, timedOut, timeoutMs),
		)
	const [
		,
		selection,
		language,
		themePreference,
		fieldDebugLogging,
		,
		pendingJoinLink,
		activeOperationId,
	] = await Promise.all([
		read('cached token', loadCachedToken(), undefined),
		read('server selection', loadStoredSelection(), defaultSelection()),
		read('language', loadStoredLanguage(), DEFAULT_LANGUAGE),
		// Like the language, so the first screen is already in the chosen theme.
		read('theme', loadStoredThemePreference(), DEFAULT_THEME_PREFERENCE),
		read('field debug logging', loadStoredFieldDebugLogging(), FIELD_DEBUG_LOGGING_DEFAULT),
		read('diagnostic log', loadPersistedDiagnosticLog(), undefined),
		// The pending join intent, read before the first render so the
		// navigator never flashes the login screen over a join that was in flight.
		read('pending join link', loadPendingJoinLink(), null),
		// Read here rather than later inside OperationPickerScreen: the whole
		// point is for RootNavigator to know it before that screen ever mounts.
		read('active operation id', loadActiveOperationId(), null),
		// Erases what the Navis-named app left behind. Touches only old keys,
		// so it runs alongside the reads above.
		read('legacy storage cleanup', clearLegacyNavisStorage(), undefined),
	])
	return {
		fieldDebugLogging,
		selection,
		language,
		themePreference,
		pendingJoinLink,
		activeOperationId,
	}
}
