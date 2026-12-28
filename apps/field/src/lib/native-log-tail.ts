// The native SDK log, trimmed to something an upload can carry.
// The transistorsoft SDK keeps its own SQLite log with its own rotation. Sentry FIELD-5 was
// an `OutOfMemoryError` from reading it unbounded; the read itself (`location/debug-log.ts`)
// now bounds it to at most `NATIVE_LOG_MAX_ENTRIES` entries, oldest first, before this file
// ever sees it. This file's own trim is a second, cheap safety net: it takes the **tail** —
// the most recent entries, the ones adjacent to whatever silence is being explained.
//
// Capped by entry COUNT first, matching the 500-entry envelope of the JS
// buffer — the ticket asks for the same unit deliberately, so the two logs stay
// comparable rather than one being described in entries and the other in kilobytes.
//
// Then capped again by BYTES, because the count alone cannot keep the promise: the server
// rejects an upload over `DEVICE_DEBUG_LOG_MAX_BYTES` (200 KB), and native entries have no
// bounded length — one stack trace can be worth a hundred ordinary lines. Trimming only by
// count would produce uploads that are silently refused, which is the same outcome as not
// logging at all, arrived at more expensively.
//
// Pure and free of the native module, so it is testable without a device (the same split
// `connectivity-state.ts` and `liaison.ts` use).

// Matches the JS ring buffer, as asked ("même enveloppe que le tampon JS à
// 500 entrées"). The real on-device size of that many native entries has NOT been measured
// — that needs a device, and it is called out on the PR. The byte ceiling below is what
// makes the unmeasured count safe in the meantime.
export const NATIVE_LOG_MAX_ENTRIES = 500

export interface NativeLogTailOptions {
	maxEntries?: number
	maxBytes: number
}

// A marker the reader can key on, so a native tail is never mistaken for enriched-log
// content when both share one upload. Deliberately verbose rather than a symbol: this is
// read by a human in the Supervision panel.
export const NATIVE_LOG_SECTION_HEADER = '--- SDK natif (dernières entrées) ---'

// Bytes as the server counts them: the schema bounds `log.length`, and a UTF-16 length is
// not a byte count for accented text — which every French log line has.
function byteLength(value: string): number {
	return new TextEncoder().encode(value).length
}

// Returns the trimmed tail, or an empty string when there is nothing worth attaching.
// Never throws: a log that cannot be read must not cost the upload its real payload.
export function buildNativeLogTail(
	rawLog: string,
	{ maxEntries = NATIVE_LOG_MAX_ENTRIES, maxBytes }: NativeLogTailOptions,
): string {
	if (maxBytes <= 0) return ''
	const lines = rawLog.split('\n').filter((line) => line.trim().length > 0)
	if (lines.length === 0) return ''

	// Tail, not head: the entries next to the incident are the recent ones.
	let kept = lines.slice(-Math.max(0, maxEntries))

	// Drop from the OLD end until it fits, so the newest entries are the ones that
	// survive — the opposite choice would keep the least relevant half.
	while (kept.length > 0 && byteLength(kept.join('\n')) > maxBytes) {
		kept = kept.slice(1)
	}
	return kept.join('\n')
}

// Composes the upload body: the enriched log first (it is the one with sequence numbers
// and the one the watermark accounts for), then the native tail under its header.
//
// The native section is best-effort and always last: if it has to be dropped to fit, the
// enriched log — which the watermark has already committed to sending — still goes up
// whole. Losing the extra never costs the baseline.
export function composeUploadBody(
	enrichedLog: string,
	nativeTail: string,
	maxBytes: number,
): string {
	if (!nativeTail) return enrichedLog
	const separator = `\n\n${NATIVE_LOG_SECTION_HEADER}\n`
	const budget = maxBytes - byteLength(enrichedLog) - byteLength(separator)
	if (budget <= 0) return enrichedLog
	const fitted = buildNativeLogTail(nativeTail, { maxBytes: budget })
	if (!fitted) return enrichedLog
	return `${enrichedLog}${separator}${fitted}`
}
