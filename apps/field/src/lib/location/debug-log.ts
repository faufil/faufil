// Field diagnostic logging for the background position pipeline.
// Writes through `BackgroundGeolocation.logger` (transistorsoft's own
// persistent, SQLite-backed native log — react-native-background-geolocation
// `Logger` API) rather than a separate JS-side log file: that log already
// captures the SDK's own internal activity (including its license
// validation banner at startup, which has no dedicated JS query API), so
// routing our own JS-side events through the same sink gives one
// chronologically unified log to export, instead of two to correlate by hand. Every
// function here is a no-op unless field debug logging (field-debug.ts) is on — this must
// never add log volume/native calls to the normal production path.
import BackgroundGeolocation, { type LogLevel } from 'react-native-background-geolocation'

import { isFieldDebugLoggingEnabled } from '../field-debug'
import { NATIVE_LOG_MAX_ENTRIES } from '../native-log-tail'
import { NATIVE_LOG_MAX_DAYS, toChronological } from './native-log-order'
import type { LocationReading } from './types'

export function fieldDebugLog(message: string): void {
	if (!isFieldDebugLoggingEnabled()) return
	BackgroundGeolocation.logger.info(`[Faufil] ${message}`)
}

export function fieldDebugLogReading(
	source: 'location' | 'heartbeat',
	reading: LocationReading,
): void {
	fieldDebugLog(
		`onLocation reçu (source=${source}) lat=${reading.lat} lon=${reading.lon} ` +
			`accuracy=${reading.accuracy} capturedAt=${reading.capturedAt.toISOString()}`,
	)
}

// `emittedAt` is the wall-clock moment the mutation was fired (captured by
// the caller, not here, so the same instant is shared across the
// 'tentative' line and whichever of 'réussi'/'échoué' follows) — `elapsedMs`
// answers exactly what field diagnosis needs ("timestamp d'émission vs de
// résolution"): how long the network round-trip actually took, as well as
// when this particular log line was written.
export function fieldDebugLogReport(
	status: 'tentative' | 'réussi' | 'échoué',
	reading: LocationReading,
	emittedAt: Date,
	extra?: string,
): void {
	const elapsedMs = Date.now() - emittedAt.getTime()
	fieldDebugLog(
		`position.report ${status} capturedAt=${reading.capturedAt.toISOString()} ` +
			`émisÀ=${emittedAt.toISOString()} écouléMs=${elapsedMs}${extra ? ` ${extra}` : ''}`,
	)
}

// The full unified log, read by ProfileScreen's export action (not gated on
// isFieldDebugLoggingEnabled() — an empty export when the setting was off is legitimate).
// /FIELD-5 — `getLog()` was unbounded (OOM on startup); `maxEntries` is now mandatory,
// bound enforced in SQL, reordered back to chronological by `toChronological`.
export function getFieldDebugLog(maxEntries: number = NATIVE_LOG_MAX_ENTRIES): Promise<string> {
	return BackgroundGeolocation.logger
		.getLog({ order: BackgroundGeolocation.logger.ORDER_DESC, limit: maxEntries })
		.then(toChronological)
}

// An acceptance criterion asks the log to clearly state whether the SDK
// considers the license valid at runtime, rather than point at raw native
// output for the tester to interpret themselves. There is no JS-exposed
// license-state field/method on this SDK (confirmed by reading its .d.ts),
// but its native log carries a stable, documented marker string when
// unlicensed/invalid — "LICENSE VALIDATION FAILURE", the exact placeholder
// text this repo's own README already names (apps/field/README.md, Jalon 2).
// Scanning for it turns "go find and interpret a log line" into a verdict
// written directly into the log. Deliberately not claimed as a positive
// "valid" confirmation — only the absence of the known failure marker is
// checked, since no equivalent documented success-marker string exists to
// match against; overclaiming a positive result we can't actually verify
// would be worse than the honest "no failure detected" phrasing below.
const LICENSE_FAILURE_MARKER = 'LICENSE VALIDATION FAILURE'

export function summarizeLicenseStatus(log: string): string {
	return log.includes(LICENSE_FAILURE_MARKER)
		? `licence : ÉCHEC DE VALIDATION détecté ("${LICENSE_FAILURE_MARKER}" présent dans les journaux natifs du démarrage).`
		: 'licence : aucun échec de validation détecté dans les journaux natifs du démarrage.'
}

// Applied to `BackgroundGeolocation.ready()`'s config (transistorsoft-provider.ts).
// `logLevel` is omitted when disabled; `logMaxDays` (native-log-order.ts) is set
// unconditionally — the store-side OOM bound holds regardless of verbose logging.
export function fieldDebugLoggerConfig(): { logLevel?: LogLevel; logMaxDays: number } {
	return isFieldDebugLoggingEnabled()
		? { logLevel: BackgroundGeolocation.LogLevel.Verbose, logMaxDays: NATIVE_LOG_MAX_DAYS }
		: { logMaxDays: NATIVE_LOG_MAX_DAYS }
}
