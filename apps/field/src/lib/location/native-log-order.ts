// FIELD-5: split out of debug-log.ts so each half of the OOM fix (bounded read,
// bounded store) can be tested and sized on its own; `getFieldDebugLog`/`fieldDebugLoggerConfig`
// in debug-log.ts are the only callers.

// `order: ORDER_DESC` is what makes `limit` mean "the N *newest*" rather than "the first N
// ever written" — the native read is a plain SQL query on `logging_event`, oldest rows first
// unless told otherwise, and the newest entries are the ones adjacent to whatever incident is
// being diagnosed. That leaves the string newest-first, backwards from every downstream
// reader (`buildNativeLogTail`'s tail-of-file logic, `summarizeLicenseStatus` scanning for a
// marker near startup, a human reading an export) — reordered back to chronological once,
// here, rather than re-derived at each call site.
export function toChronological(log: string): string {
	if (!log) return log
	return log.split('\n').reverse().join('\n')
}

// The store side of the same OOM: bounding the *read* does not bound what SQLite accumulates
// in the first place, and `TSLogReader.getLog()` does a separate, unbounded pre-pass over
// `logging_event_exception` that `limit` does not protect (not fixed here: it needs an
// on-device verification first). `logMaxDays` purges by age instead, so
// the store itself stays small regardless of how it is read.
//
// One day, not the SDK's three-day default: the diagnostic log upload fires on
// every return to the foreground, so an entry older than a day is already sent or already
// lost — nothing legitimate is waiting in a fourth-day-old row. `reset: true` in `ready()`
// reapplies this on every cold start, including on devices already running an older build.
export const NATIVE_LOG_MAX_DAYS = 1
