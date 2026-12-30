// A general-purpose, always-on diagnostic log for App Terrain, distinct
// from field-debug.ts/location/debug-log.ts (opt-in, verbose, scoped
// to the position pipeline, routed through transistorsoft's own native SDK
// logger; the two stay separate mechanisms rather than merging
// into one). This one never needs pre-enabling: it captures uncaught
// JS errors, console.error/warn, and tRPC network failures unconditionally,
// so a field tester who hits a problem can still export something useful
// after the fact without having anticipated it.
import AsyncStorage from '@react-native-async-storage/async-storage'

export type DiagnosticLogLevel = 'error' | 'warn' | 'info'

export interface DiagnosticLogEntry {
	// A strictly-increasing, clock-independent identity, assigned in log
	// order and persisted with the entry. It's what makes "read since the last
	// upload" exact: `timestamp` alone can't, being neither unique (two
	// events in the same millisecond are indistinguishable) nor guaranteed
	// monotonic (a device clock adjustment can move it backwards). `seq` has
	// neither flaw, and survives a process restart because it resumes past the
	// highest sequence still in the persisted buffer (loadPersistedDiagnosticLog).
	seq: number
	timestamp: number
	level: DiagnosticLogLevel
	message: string
}

const STORAGE_KEY = 'faufil-diagnostic-log'

// Bounded by entry count as well as by the export window, so a noisy failure loop
// can't grow the persisted buffer indefinitely. Sized for the 2-hour export during a
// Sortie en solo: a line per location reading and a motion line a minute, plus bursts.
export const MAX_DIAGNOSTIC_LOG_ENTRIES = 2000

let buffer: DiagnosticLogEntry[] = []
let loading: Promise<void> | null = null

// The next sequence number to hand out. Advances monotonically within a
// process; loadPersistedDiagnosticLog resumes it past the highest sequence
// found in storage so it never repeats or moves backward across a restart.
let nextSeq = 1

// Serializes AsyncStorage writes so two logDiagnosticEvent calls racing each
// other can't clobber one another's write with a stale buffer snapshot — each
// write waits for the previous one to actually finish before reading `buffer`
// again.
let persistChain: Promise<void> = Promise.resolve()

// Every write waits for the load, or a process started without UI (headless task,
// FCM handler) would overwrite the persisted log with its first line.
function persist(): void {
	persistChain = persistChain
		.then(() => loadPersistedDiagnosticLog())
		.then(() => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(buffer)))
		.catch(() => {})
}

// Exposed for tests that need to assert a write actually landed in
// AsyncStorage before reloading — the app itself never awaits this, logging
// is fire-and-forget by design.
export function flushDiagnosticLogPersistence(): Promise<void> {
	return persistChain
}

export function logDiagnosticEvent(level: DiagnosticLogLevel, message: string): void {
	buffer.push({ seq: nextSeq++, timestamp: Date.now(), level, message })
	if (buffer.length > MAX_DIAGNOSTIC_LOG_ENTRIES)
		buffer = buffer.slice(buffer.length - MAX_DIAGNOSTIC_LOG_ENTRIES)
	persist()
}

export function getDiagnosticLogEntries(sinceHoursAgo: number): DiagnosticLogEntry[] {
	const cutoff = Date.now() - sinceHoursAgo * 60 * 60 * 1000
	return buffer.filter((entry) => entry.timestamp >= cutoff)
}

// The incremental read the automatic upload is built on: every
// entry whose sequence is strictly greater than the last one the caller has
// already seen, in order. Exact where a time-window read can't be — no skips,
// no duplicates, and unaffected by two entries sharing a millisecond or by a
// clock that steps backward, because `seq` is monotonic by construction.
export function getDiagnosticLogEntriesSince(seq: number): DiagnosticLogEntry[] {
	return buffer.filter((entry) => entry.seq > seq)
}

// The highest sequence currently in the buffer (0 when empty) — a caller
// persists this after an incremental read so its next read resumes from
// exactly here, without having to re-derive it from the returned entries when
// the read came back empty.
export function getLatestDiagnosticLogSeq(): number {
	return buffer.length > 0 ? (buffer[buffer.length - 1]?.seq ?? 0) : 0
}

export function formatDiagnosticLog(entries: DiagnosticLogEntry[]): string {
	return entries
		.map(
			(entry) =>
				`[${new Date(entry.timestamp).toISOString()}] ${entry.level.toUpperCase()}: ${entry.message}`,
		)
		.join('\n')
}

export async function exportDiagnosticLog(windowHours: number): Promise<string> {
	await loadPersistedDiagnosticLog()
	return formatDiagnosticLog(getDiagnosticLogEntries(windowHours))
}

// Called at app startup (App.tsx's bootstrap gate) and before every write (`persist`)
// so exported logs cover earlier processes too, a crash first of all. Reads
// storage once per process: every caller shares one promise. Entries logged this
// session before it resolved are kept, ordered after the persisted ones.
export function loadPersistedDiagnosticLog(): Promise<void> {
	loading ??= readPersistedDiagnosticLog()
	return loading
}

async function readPersistedDiagnosticLog(): Promise<void> {
	try {
		const raw = await AsyncStorage.getItem(STORAGE_KEY)
		const persisted = raw ? (JSON.parse(raw) as DiagnosticLogEntry[]) : []

		// Migration for logs persisted before the `seq` field: they carry none.
		// Stamp any that lack one, in stored order, so every persisted entry ends
		// up with a unique, increasing sequence before we resume the counter past
		// them. (A partially-migrated buffer — some with, some without — is handled
		// too: a present sequence is trusted and advances the migration cursor.)
		let migrateSeq = 0
		const normalized = persisted.map((entry) => {
			const seq = typeof entry.seq === 'number' ? entry.seq : ++migrateSeq
			if (seq > migrateSeq) migrateSeq = seq
			return { ...entry, seq }
		})
		const maxPersisted = normalized.reduce((max, entry) => Math.max(max, entry.seq), 0)

		// Entries logged this session before this load resolved were stamped from 1:
		// restamp them past the persisted high-water so `seq` stays strictly increasing
		// across the restart. Safe: no incremental reader runs before the load completes,
		// so no consumer has seen these provisional sequences.
		nextSeq = maxPersisted + 1
		const session = buffer.map((entry) => ({ ...entry, seq: nextSeq++ }))
		buffer = [...normalized, ...session].slice(-MAX_DIAGNOSTIC_LOG_ENTRIES)
	} catch {
		// Storage unavailable/corrupt — start from whatever was already logged
		// this session rather than failing the whole app bootstrap over it.
	}
}

// Test-only reset (same precedent as field-debug.test.ts) — nothing in the
// app itself needs to clear the buffer or the shared load mid-session.
export function __resetDiagnosticLogForTests(): void {
	buffer = []
	loading = null
	nextSeq = 1
	persistChain = Promise.resolve()
}

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

function describeFetchInput(input: RequestInfo | URL): string {
	if (typeof input === 'string') return input
	if (input instanceof URL) return input.toString()
	return input.url
}

// Wraps whichever `fetch` tRPC's httpBatchLink would otherwise use directly
// (trpc.ts) — a thrown error means the request never got a response at all
// (offline, DNS failure, timeout); a non-ok response still completed the
// round-trip but reports a server/gateway failure. Both count as "échec
// réseau" for this ticket's acceptance criteria; only the exception case
// interrupts the caller (an HTTP error status is still a valid Response for
// tRPC's own error handling downstream to interpret).
export function createDiagnosticLoggingFetch(baseFetch: FetchLike): FetchLike {
	return async (input, init) => {
		const url = describeFetchInput(input)
		try {
			const response = await baseFetch(input, init)
			if (!response.ok) {
				logDiagnosticEvent('warn', `network response ${response.status} for ${url}`)
			}
			return response
		} catch (error) {
			logDiagnosticEvent('error', `network failure for ${url}: ${String(error)}`)
			throw error
		}
	}
}

interface ErrorUtilsLike {
	getGlobalHandler(): (error: unknown, isFatal: boolean) => void
	setGlobalHandler(handler: (error: unknown, isFatal: boolean) => void): void
}

// React Native's own global uncaught-exception hook (Libraries/vendor/core/
// ErrorUtils.js) — the same mechanism third-party crash reporters (Sentry,
// Bugsnag) hook into. Chains to whatever handler was previously installed
// (RN's own redbox/exception manager in dev, the default crash behavior in
// prod) rather than replacing it — this must add a log line, never change
// what happens to the error itself. `errorUtils` defaults to the real global
// so the app only needs one no-arg call at startup; tests inject a fake.
export function installGlobalErrorLogging(
	errorUtils: ErrorUtilsLike | undefined = (globalThis as { ErrorUtils?: ErrorUtilsLike })
		.ErrorUtils,
): void {
	if (!errorUtils) return
	const previousHandler = errorUtils.getGlobalHandler()
	errorUtils.setGlobalHandler((error, isFatal) => {
		const description = error instanceof Error ? (error.stack ?? error.message) : String(error)
		logDiagnosticEvent('error', `uncaught ${isFatal ? 'fatal' : 'non-fatal'} error: ${description}`)
		previousHandler(error, isFatal)
	})
}

// console.error/warn catch library/runtime-reported problems (React
// warnings, native module errors) that never reach installGlobalErrorLogging
// above because nothing actually throws — still exactly the kind of signal
// "what went wrong" diagnosis after the fact needs. Always calls through to
// the original console method first-class, unmodified, so devtools/Metro
// output is unaffected.
export function installConsoleLogging(consoleObj: Console = console): void {
	const originalError = consoleObj.error.bind(consoleObj)
	const originalWarn = consoleObj.warn.bind(consoleObj)

	consoleObj.error = (...args: unknown[]) => {
		logDiagnosticEvent('error', args.map(String).join(' '))
		originalError(...args)
	}
	consoleObj.warn = (...args: unknown[]) => {
		logDiagnosticEvent('warn', args.map(String).join(' '))
		originalWarn(...args)
	}
}
