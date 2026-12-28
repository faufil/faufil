// The single arbitration behind `useFieldSession()`: what session to
// show when Better Auth's own live check (`useSession()`) hasn't answered yet, or
// answers with nothing. Pure/React-free so every branch is asserted directly, without
// mounting a navigator or faking a fetch response.
//
// Grounded in how better-auth's own `session-atom.mjs` actually settles (read from
// node_modules, not guessed): a real HTTP error (`error.status` a number) only clears
// its own live `data` when `status === 401` — any other status (most commonly a 5xx)
// keeps the previous live value untouched. A *thrown* fetch — the 15s timeout from
// `fetch-timeout.ts` included, now wired into `createFieldAuthClient` — settles into
// `error` with no `status` at all (session-atom's `catch` branch stores the raw thrown
// value). Neither of those two non-401 shapes is a verdict, so neither may revoke what
// this app has cached — only a genuine 401, or a clean "no session" answer carrying no
// error at all (Better Auth's normal response to a token that resolves to nothing),
// counts as one.

export interface AuthErrorLike {
	status?: number
}

export interface FieldSessionInput<TSession> {
	// Whether Better Auth's `useSession()` has completed its current live check. Must
	// stay `true` only while nothing at all is known yet — see `useFieldSession`, which
	// stops exposing this as "still loading" the moment a session (live or cached) is
	// available to show, exactly so a cached session never waits out a live answer.
	isPending: boolean
	liveSession: TSession | null
	liveError: AuthErrorLike | null
	cachedSession: TSession | null
}

export type FieldSessionSource = 'live' | 'cached' | 'none'

export interface FieldSessionResult<TSession> {
	session: TSession | null
	source: FieldSessionSource
	// Whether the caller should clear whatever is cached (Keychain) — only ever true
	// together with `source: 'none'`, and only when there was something to clear.
	revokeCache: boolean
}

function cachedOrNone<TSession>(cachedSession: TSession | null): FieldSessionResult<TSession> {
	return cachedSession
		? { session: cachedSession, source: 'cached', revokeCache: false }
		: { session: null, source: 'none', revokeCache: false }
}

export function resolveFieldSession<TSession>(
	input: FieldSessionInput<TSession>,
): FieldSessionResult<TSession> {
	if (input.liveSession) {
		return { session: input.liveSession, source: 'live', revokeCache: false }
	}

	// Nothing has come back yet — an available cached session is shown optimistically
	// rather than blocking on an answer that offline may never deliver in time.
	if (input.isPending) {
		return cachedOrNone(input.cachedSession)
	}

	// Settled, with no live session. A clean "no session" (no error at all — Better
	// Auth's ordinary answer for a token that no longer resolves to anything) or an
	// explicit 401 are both verdicts and revoke the cache. A thrown fetch (no HTTP
	// status reached at all) or any other status (a 5xx, say) carries no verdict.
	const isVerdict = input.liveError === null || input.liveError.status === 401
	if (!isVerdict) {
		return cachedOrNone(input.cachedSession)
	}
	return { session: null, source: 'none', revokeCache: input.cachedSession !== null }
}
