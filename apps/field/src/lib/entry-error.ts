import { isTransportFailure } from '@faufil/domain'

// One classifier for the whole App Terrain entry path (magic link, join-link
// read on both screens, the join itself, account creation).
//
// A pure network failure and a genuinely revoked link produced the same screen
// everywhere, which pointed the user at the wrong action: they were told to ask their
// coordinator for a new link when all they needed was to retry under better coverage.
// Worse, the server already distinguishes invalid email, missing name, dead link,
// closed Operation and rate limiting — information it produces and the client threw
// away, so a tester who had been rate-limited read "erreur" and immediately retried,
// making it worse.
//
// This lives in one place on purpose. Copied into five call sites it would diverge
// again at the next ticket; the AC asks for exactly that single home.

export type EntryErrorFamily =
	// Nothing was reached. Retrying is the action that can work.
	| 'transport'
	// The link is dead — unknown, revoked, or its Operation closed. Retrying cannot
	// help; a new link must be requested.
	| 'dead-link'
	// The submission itself is wrong: invalid email, missing name. Correctable here.
	| 'input'
	// Too many attempts. Split out of `input` deliberately: the only useful advice is
	// to wait, and telling someone to "try again" is what deepens the limit.
	| 'rate-limited'
	// The deep link itself never made sense — an undecodable or missing parameter.
	// Never produced by `classifyEntryError`: this is caught before any
	// request is even attempted, by the three deep-link hooks themselves.
	| 'malformed-link'

export interface EntryError {
	family: EntryErrorFamily
	// The server's own code when there was one, for the specific message. Never shown
	// raw — the family picks the wording, the code only refines it.
	code?: string
}

// The codes apps/api/src/join-account.ts already returns.
const DEAD_LINK_CODES = new Set(['INVALID_JOIN_LINK', 'OPERATION_CLOSED', 'JOIN_LINK_REVOKED'])
const INPUT_CODES = new Set(['INVALID_EMAIL', 'NAME_REQUIRED'])

// Statuses that mean "the server answered, and said no to this link".
const DEAD_LINK_STATUSES = new Set([403, 404, 410])

export interface EntryErrorInput {
	// A thrown error, a `{ data, error }` error object, anything the call site holds.
	error?: unknown
	// The HTTP status, when the call site has a Response.
	status?: number
	// The `error` field of the server's JSON body, when there was one.
	code?: string
}

export function classifyEntryError(input: EntryErrorInput): EntryError {
	// Transport first: nothing else can be trusted about a request that never
	// completed, and a synthesised 500 from the fetch layer would otherwise read as a
	// server answer.
	if (neverLanded(input)) return { family: 'transport' }

	if (input.status === 429 || input.code === 'RATE_LIMITED') return { family: 'rate-limited' }

	if (input.code && DEAD_LINK_CODES.has(input.code)) {
		return { family: 'dead-link', code: input.code }
	}
	if (input.code && INPUT_CODES.has(input.code)) return { family: 'input', code: input.code }

	if (input.status !== undefined && DEAD_LINK_STATUSES.has(input.status)) {
		return { family: 'dead-link' }
	}
	if (input.status === 400) return { family: 'input', code: input.code }

	// A 5xx is the server failing rather than refusing: retrying is still the sensible
	// advice, so it joins the transport family rather than inventing a fifth one.
	if (input.status !== undefined && input.status >= 500) return { family: 'transport' }

	// Nothing identifiable. "Couldn't reach it, try again" is the safer default than
	// "your link is dead": it sends the user somewhere recoverable rather than to
	// their coordinator.
	return { family: 'transport' }
}

// A query that resolved to no data, with no error to inspect — the join-link reads'
// only current signal. Callers pass what they have; absence of data alone cannot tell
// a dead link from a failed fetch, so this stays explicit rather than guessed.
export function classifyMissingResource(error: unknown): EntryError {
	if (error === undefined || error === null) return { family: 'dead-link' }
	return classifyEntryError({ error })
}

function asAuthErrorLike(error: unknown) {
	if (error === null || error === undefined) return undefined
	if (typeof error === 'object') {
		const candidate = error as { status?: number; statusText?: string; message?: unknown }
		return {
			status: candidate.status,
			statusText: candidate.statusText,
			message: typeof candidate.message === 'string' ? candidate.message : undefined,
		}
	}
	return { message: String(error) }
}

// A transport failure, or a bare rejection with no response attached.
function neverLanded(input: EntryErrorInput): boolean {
	if (isTransportFailure(asAuthErrorLike(input.error))) return true
	return input.error instanceof Error && input.status === undefined && input.code === undefined
}

// The `error` field apps/api returns. Best effort by design: a body that isn't
// the expected JSON tells us nothing extra, and must not turn a classifiable failure
// into a thrown one.
export async function readErrorCode(response: {
	json: () => Promise<unknown>
}): Promise<string | undefined> {
	try {
		const body = (await response.json()) as { error?: unknown }
		return typeof body?.error === 'string' ? body.error : undefined
	} catch {
		return undefined
	}
}

// The i18n key for a family — one mapping, so five screens cannot drift apart in what
// they call the same failure.
export function entryErrorMessageKey(entryError: EntryError): string {
	if (entryError.family === 'input' && entryError.code === 'INVALID_EMAIL') {
		return 'field.entryError.invalidEmail'
	}
	if (entryError.family === 'input' && entryError.code === 'NAME_REQUIRED') {
		return 'field.entryError.nameRequired'
	}
	switch (entryError.family) {
		case 'transport':
			return 'field.entryError.transport'
		case 'dead-link':
			return 'field.entryError.deadLink'
		case 'rate-limited':
			return 'field.entryError.rateLimited'
		case 'malformed-link':
			return 'field.entryError.malformedLink'
		default:
			return 'field.entryError.input'
	}
}

// Only a transport failure gets a "Réessayer": offering it on a dead link is what sent
// people retrying something that can never succeed, and offering it while rate-limited
// actively deepens the limit.
export function offersRetry(entryError: EntryError): boolean {
	return entryError.family === 'transport'
}
