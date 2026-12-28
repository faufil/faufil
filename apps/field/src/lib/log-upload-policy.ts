import type { AppStateStatus } from 'react-native'

// When the diagnostic log goes up, and how much of it.
//
// The log has been strictly local until now: the only way to read it was to ask a tester
// to open the app, find their profile and share a text through the phone's share sheet.
// On an intermittent fault, in the field, with a volunteer tester, that never happens at
// the right moment — and the silence to explain is precisely that of an app nobody opens.
//
// Every decision here is a trap that would otherwise only show up on a device, which is
// why they live in a pure module: what counts as coming back to the foreground, what the
// rate limit really has to survive, and which entries to send.

// At most one upload per minute.
export const MIN_UPLOAD_INTERVAL_MS = 60_000

// iOS emits `inactive` for an incoming call, a control-centre swipe, or the app switcher.
// Without care, every one-second interruption would look like a return to the foreground
// and fire an upload. Passing through `inactive` is NOT leaving the foreground: only a
// real `background` counts as having left.
//
// The first mount is the other trap: the app is already `active` at that point, and
// treating "no previous state → active" as a return would upload on every launch,
// defeating the rate limit's whole purpose on a device the OS kills often.
export function isForegroundReturn(previous: AppStateStatus | null, next: AppStateStatus): boolean {
	if (next !== 'active') return false
	if (previous === null) return false
	return previous === 'background'
}

// The state to remember for the next comparison. `inactive` is deliberately not recorded:
// remembering it would erase the fact that we were in `background` before it, and the
// following `active` would then read as a genuine return.
export function nextRememberedState(
	previous: AppStateStatus | null,
	next: AppStateStatus,
): AppStateStatus | null {
	if (next === 'inactive') return previous
	return next
}

export type UploadDecision =
	| { kind: 'upload'; fromSeq: number; toSeq: number }
	// Nothing new since the last successful upload — an empty window has nothing to say,
	// and the server rejects an empty payload anyway.
	| { kind: 'nothing-new' }
	// Within the minute since the last successful upload.
	| { kind: 'too-soon' }
	// Not signed in: an upload is what attaches a trace to someone, and there is nobody
	// to attach it to.
	| { kind: 'not-authenticated' }

export function decideUpload(input: {
	isAuthenticated: boolean
	// The watermark: the highest sequence already uploaded successfully. 0 when nothing
	// ever has been.
	lastUploadedSeq: number
	// When the last upload succeeded, or null.
	lastUploadAt: number | null
	latestSeq: number
	now: number
}): UploadDecision {
	if (!input.isAuthenticated) return { kind: 'not-authenticated' }

	if (input.lastUploadAt !== null && input.now - input.lastUploadAt < MIN_UPLOAD_INTERVAL_MS) {
		return { kind: 'too-soon' }
	}

	// Everything since the last *successful* upload — not a sliding time window, which
	// would re-send the same entries for ever and make two uploads overlap.
	if (input.latestSeq <= input.lastUploadedSeq) return { kind: 'nothing-new' }

	return { kind: 'upload', fromSeq: input.lastUploadedSeq + 1, toSeq: input.latestSeq }
}

// A failure leaves the watermark untouched, so the next return to the foreground resends
// the same window rather than skipping it. Advancing on anything but success is how a
// gap becomes permanent — and a gap is exactly what we are trying to explain.
export function advanceWatermark(
	current: { lastUploadedSeq: number; lastUploadAt: number | null },
	uploaded: { toSeq: number; at: number },
): { lastUploadedSeq: number; lastUploadAt: number } {
	return {
		// `Math.max` rather than assignment: a late response from a superseded attempt must
		// never drag the watermark backwards and cause a re-send of entries already stored.
		lastUploadedSeq: Math.max(current.lastUploadedSeq, uploaded.toSeq),
		lastUploadAt: uploaded.at,
	}
}
