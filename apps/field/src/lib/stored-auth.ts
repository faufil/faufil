// What the Keychain should hold after one auth response. Pure, so every case of
// the issue is asserted without a Keychain or a fetch.
//
// Better Auth 1.7 never sends the bearer token and the session in the same response
// after a password or 2FA sign-in: the sign-in carries `set-auth-token` with only
// `{token, user}`, and the `/get-session` that follows carries the session with no
// header (it only re-sends one when it renews the session, after 24 h). Requiring both
// in one response left those phones with a bare token, so an offline cold start had
// no session to open with. The session is now kept from whichever response
// carries it, paired with the token this app already holds.

export interface StoredAuth<TSession> {
	token: string | null
	session: TSession | null
}

export interface AuthResponseFacts<TSession> {
	// The bearer token this request was sent with, null when it was sent without one.
	sentToken: string | null
	// The `set-auth-token` response header, if any.
	headerToken: string | null
	// The session the response body carries, if any.
	session: TSession | null
}

interface SessionWithToken {
	session: { token: string }
}

function decodeToken(token: string): string {
	try {
		return decodeURIComponent(token)
	} catch {
		return token
	}
}

// The bearer token is the signed session cookie, `<session.token>.<signature>` (Better
// Auth's bearer plugin), so a session belongs to a token when it names its first part.
export function sessionMatchesToken(session: SessionWithToken, token: string): boolean {
	return decodeToken(token).split('.')[0] === session.session.token
}

function sessionFor<TSession extends SessionWithToken>(
	token: string,
	candidates: Array<TSession | null>,
): TSession | null {
	return candidates.find((session) => session && sessionMatchesToken(session, token)) ?? null
}

// Returns the new state to store, or null when nothing changes.
export function nextStoredAuth<TSession extends SessionWithToken>(
	current: StoredAuth<TSession>,
	response: AuthResponseFacts<TSession>,
): StoredAuth<TSession> | null {
	// A request sent before a sign-out or a change of account answers for a token this
	// app no longer holds: whatever it carries belongs to nobody now.
	if (response.sentToken !== current.token) return null
	const token = response.headerToken ?? current.token
	if (!token) return null
	// A new token never keeps the session of the account before it.
	const session = sessionFor(token, [response.session, current.session])
	if (token === current.token && session === current.session) return null
	return { token, session }
}
