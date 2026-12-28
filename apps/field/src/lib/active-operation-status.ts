// Which Operation, if any, this device is currently connected to and transmitting
// position for.
//
// The list gave no indication either way: a responder could not tell, from the operations
// list, whether they were still transmitting somewhere — or nowhere at all. On an app
// whose entire reason to exist is position transmission, "am I on?" is the one question it
// must never leave ambiguous.
//
// **This is device-local truth, and deliberately so.** The server cannot answer it: which
// Operation this handset is tracking lives in a persisted local id
// (`active-operation.ts`), and whether it is actually emitting depends on facts only this
// device knows. A server-side field would have to be inferred from position arrival times —
// exactly the client-side guess the ticket rules out, only worse for being dressed up as
// authority.
//
// It also encodes today's architecture honestly: App Terrain tracks **exactly one**
// Operation at a time. Nothing here can report two, and the wording it drives must not
// suggest otherwise.
//
// The original two-input version (`activeOperationId` + `isPaused`) only ever
// asked "does the user intend to transmit here", never "is anything actually arriving at
// the server". That let the badge say "Vous transmettez ici" while nothing was: no
// Assignment on the tracked Operation (a write rejected with a 2xx), the SDK
// stopped or its permission pulled, a dead session silently dropping every upload, or the
// simulator's SDK stuck `stationary` forever. This module now reads the honest device-local
// facts that already exist for other reasons — `loadLastReportedAt()` (the last batch
// the server actually *retained*) and the SDK's own running state
// (`locationProvider.isTracking()`) — instead of trusting intent alone.

// How long a silence is tolerated before the badge stops claiming transmission.
// Comfortably above the native heartbeat (60s, `HEARTBEAT_INTERVAL_SECONDS` in
// transistorsoft-provider.ts) so a single missed heartbeat cycle alone never flips the
// badge, and wide enough to ride out a short network cut (a tunnel, a dead zone) without
// flapping on and off — while still being an honest few minutes, not a number picked to
// never trigger. Deliberately NOT derived from the per-Moyen reporting cadence (not
// yet built): coupling to it would block this fix on that one landing first.
export const TRANSMISSION_FRESHNESS_MS = 3 * 60 * 1000

export type ActiveOperationStatus =
	// Tracking this Operation, SDK running, and a batch was retained recently. The only
	// state allowed to say "Vous transmettez ici".
	| { kind: 'transmitting'; operationId: string }
	// This is the active Operation, but nothing is going out — the Moyen is paused
	// (`unavailable`), so position is deliberately cut. Distinct from
	// 'tracked-silent' below: this has a known, self-explanatory cause and keeps its own
	// copy rather than being folded into an unexplained silence.
	| { kind: 'paused'; operationId: string }
	// This is the active Operation, but nothing observable says it's transmitting, for any
	// reason other than a deliberate Pause: no Assignment, the SDK stopped, or the last
	// retained batch is stale/never happened. Deliberately one bucket, not a diagnosis —
	// the device often can't tell which of these it is, and guessing a cause it doesn't
	// know would be its own kind of dishonesty.
	| { kind: 'tracked-silent'; operationId: string }
	// This is the active Operation, but the facts needed to say anything else
	// (`lastReportedAt`, SDK state, `assignment.myCurrent`) haven't loaded yet. Never
	// rendered as a badge — see `rowBadgeMessageKey` — so the first render can't assert
	// something it doesn't yet know.
	| { kind: 'unknown'; operationId: string }
	// No active Operation at all.
	| { kind: 'disconnected' }

// The facts `resolveActiveOperationStatus` weighs, bundled into one named type
// rather than left as an inline object: they travel together at the function's one call
// site (`OperationPickerScreen.tsx`) too.
export interface ActiveOperationFacts {
	// The persisted active-operation id, or null when tracking is stopped.
	activeOperationId: string | null
	// Whether every fact below has actually loaded. False makes every other field here
	// irrelevant — the result is 'unknown', not a guess built from partial/default values.
	factsReady: boolean
	// Whether the Moyen on that Operation is paused (`unavailable`).
	isPaused: boolean
	// Whether the tracked Operation has a confirmed Assignment on this device. A missing
	// Assignment is a 2xx-rejected write — the server never records it, so
	// this can't be folded into "not paused".
	hasAssignment: boolean
	// `locationProvider.isTracking()` — is the SDK started at all.
	sdkTracking: boolean
	// `loadLastReportedAt()` — the last batch the server actually retained, or null
	// if none ever was.
	lastReportedAt: Date | null
	// `locationProvider.getPendingRecordCount()`: how many captures the native SQLite
	// queue is still holding, unacknowledged by the server. A LIVE native fact, read fresh
	// every time this resolves rather than accumulated by a JS-side observer — unlike
	// `lastReportedAt`, it can't go stale just because the JS thread was frozen or absent
	// for a while. Used only to interpret a STALE `lastReportedAt`: an empty queue despite
	// staleness means nothing failed to deliver, only that nothing was watching to refresh
	// the mark; a non-empty queue means delivery is genuinely stuck.
	pendingRecordCount: number
	// Injected rather than read internally, so this stays a pure function a test can call
	// with any clock.
	now: Date
}

export function resolveActiveOperationStatus(input: ActiveOperationFacts): ActiveOperationStatus {
	if (!input.activeOperationId) return { kind: 'disconnected' }
	const operationId = input.activeOperationId

	if (!input.factsReady) return { kind: 'unknown', operationId }
	if (input.isPaused) return { kind: 'paused', operationId }
	if (!input.hasAssignment) return { kind: 'tracked-silent', operationId }
	if (!input.sdkTracking) return { kind: 'tracked-silent', operationId }
	if (!input.lastReportedAt) return { kind: 'tracked-silent', operationId }

	const age = input.now.getTime() - input.lastReportedAt.getTime()
	if (age <= TRANSMISSION_FRESHNESS_MS) return { kind: 'transmitting', operationId }

	// The mark is stale. Before concluding silence, ask the one fact that isn't
	// itself vulnerable to a frozen/absent JS thread: the native queue. Empty means
	// nothing has failed to deliver — the stale mark just means nobody was watching to
	// refresh it, which is a gap in OBSERVATION, not a gap in TRANSMISSION, and asserting
	// the latter from the former is exactly the guess this module already refuses to make
	// elsewhere in this function. A non-empty queue is the opposite: real evidence of
	// records piling up undelivered — that IS silence, same as every branch above.
	if (input.pendingRecordCount === 0) return { kind: 'unknown', operationId }
	return { kind: 'tracked-silent', operationId }
}

// Whether a given row in the list is the one being tracked. Only ever true for one row —
// the single-active-operation reality, enforced here rather than trusted at each call
// site. True for 'unknown' too: it is still the tracked row, just not yet resolved enough
// to badge.
export function isRowActive(status: ActiveOperationStatus, operationId: string): boolean {
	return status.kind !== 'disconnected' && status.operationId === operationId
}

export function rowBadgeMessageKey(
	status: ActiveOperationStatus,
	operationId: string,
): string | null {
	if (!isRowActive(status, operationId)) return null
	switch (status.kind) {
		case 'transmitting':
			return 'field.operations.transmittingHere'
		case 'paused':
			return 'field.operations.pausedHere'
		case 'tracked-silent':
			return 'field.operations.trackedSilentHere'
		case 'unknown':
			// No badge until the facts are in, rather than a default that might be
			// wrong for the half-second it takes to load.
			return null
		default:
			return null
	}
}

// The banner above the list when nothing is being tracked. Null when something is: the
// row badge already says where, and repeating it above would be noise.
export function disconnectedNoticeMessageKey(status: ActiveOperationStatus): string | null {
	return status.kind === 'disconnected' ? 'field.operations.disconnectedFromAll' : null
}
