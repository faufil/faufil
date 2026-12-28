import { classifyEntryError } from './entry-error'

// What a failed send means, and therefore what happens to the entry.
//
// This is the difference between a queue that helps and one that loops forever. A dead
// zone must retry indefinitely; a revoked right, a POI Type deleted meanwhile or a closed
// Operation must not — no number of retries fixes any of them, and an entry that keeps
// trying is an entry whose author is never told it will not go.
//
// Built on the mutation error classifier rather than a second set of rules: that module already
// decides transport-versus-refusal for the whole entry path, and two answers to the same
// question is how they drift apart.

export type SendVerdict =
	// Try again later — the request never landed.
	| { kind: 'retry' }
	// It landed and was refused. Retrying cannot change the answer.
	| { kind: 'give-up'; messageKey: string }

// tRPC surfaces the HTTP status on `error.data.httpStatus` and the server's code on
// `error.data.code`; a thrown network error has neither.
interface TrpcLikeError {
	message?: unknown
	data?: { httpStatus?: number; code?: string } | null
}

export function classifySendFailure(error: unknown): SendVerdict {
	const candidate = (error ?? {}) as TrpcLikeError
	const status = candidate.data?.httpStatus
	const code = candidate.data?.code

	// Refusals this queue knows are permanent, checked before delegating. The
	// classifier defaults an unrecognised failure to `transport` — the right call on the
	// entry path, where retrying is the recoverable advice — but it does not know about
	// 409, which here means the id collides with another Operation's POI and can never
	// succeed. Naming them here keeps the classifier the single authority on transport-versus-
	// refusal without teaching it this queue's vocabulary.
	if (status === 409 || code === 'CONFLICT') {
		return { kind: 'give-up', messageKey: 'field.poiOutbox.failureConflict' }
	}

	const classified = classifyEntryError({
		error,
		status,
		// The classifier reads the server's own error code; tRPC's `code` is its
		// equivalent here.
		code: typeof code === 'string' ? code : undefined,
	})

	// Anything that did not reach the server keeps its place in the queue, uncapped.
	if (classified.family === 'transport') return { kind: 'retry' }
	// Too many requests is temporary by definition — the one refusal worth waiting out.
	if (classified.family === 'rate-limited') return { kind: 'retry' }

	return { kind: 'give-up', messageKey: giveUpMessageKey(code, status) }
}

// A named reason where the server gave one. Vague is acceptable here — what is not
// acceptable is silence, or "réessayez" for something no retry can fix.
function giveUpMessageKey(code: string | undefined, status: number | undefined): string {
	if (code === 'FORBIDDEN' || status === 403) return 'field.poiOutbox.failureForbidden'
	if (code === 'NOT_FOUND' || status === 404) return 'field.poiOutbox.failureNotFound'
	if (code === 'CONFLICT' || status === 409) return 'field.poiOutbox.failureConflict'
	return 'field.poiOutbox.failureRefused'
}

// The `field.poiOutbox.*` keys above interpolate the POI's name; the
// other kinds have none. Each non-POI call site maps its `messageKey` through this to a
// kind-neutral phrasing, same four reasons (forbidden/not-found/conflict/refused).
const GENERIC_OUTBOX_MESSAGE_KEYS: Record<string, string> = {
	'field.poiOutbox.failureForbidden': 'field.outbox.failureForbidden',
	'field.poiOutbox.failureNotFound': 'field.outbox.failureNotFound',
	'field.poiOutbox.failureConflict': 'field.outbox.failureConflict',
	'field.poiOutbox.failureRefused': 'field.outbox.failureRefused',
}

export function genericFailureMessageKey(poiMessageKey: string): string {
	// A file refusal already names its reason (message-attachment-lane.ts).
	if (poiMessageKey.startsWith('field.messages.files.')) return poiMessageKey
	return GENERIC_OUTBOX_MESSAGE_KEYS[poiMessageKey] ?? 'field.outbox.failureRefused'
}

// `accepted: false` on a `queued` outcome means the outbox refused the write at
// the door (full, `MAX_OUTBOX_ENTRIES`), not an ordinary queued send: every non-POI-create
// call site (status change, arrival, self-assign, unassign) needs to tell the two apart in
// its own feedback, so that one-line decision lives here once rather than as an if/else
// repeated at each site.
export function queuedFeedbackKey(accepted: boolean): string {
	return accepted ? 'field.outbox.queued' : 'field.outbox.full'
}
