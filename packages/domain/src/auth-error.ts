// Telling "the server said no" apart from "nothing answered". Both used to
// render as « Email ou mot de passe incorrect », which is how a scheme mismatch — an
// HTTPS local API behind an `http://` profile — presented itself as bad credentials
// and sent devs looking in entirely the wrong place.
//
// A transport failure never reaches the server, so it carries no real HTTP status.
// Better Auth's fetch layer surfaces it as a synthesised `500 / "Fetch Error"` when
// it catches the rejection itself, and lets the rejection through otherwise — hence
// both the shape check and the message check below. Anything with a genuine status
// text from a real response (401, 403, …) is an answer, not a failure to connect.

export interface AuthErrorLike {
	status?: number
	statusText?: string
	message?: string
}

// React Native's fetch says "Network request failed"; the web/undici wording differs,
// so match the family rather than one engine's exact string.
const TRANSPORT_MESSAGE =
	/network request failed|failed to fetch|network error|econnrefused|certificate|ssl|tls/i

export function isTransportFailure(error: AuthErrorLike | null | undefined): boolean {
	if (!error) return false
	if (error.statusText === 'Fetch Error') return true
	return TRANSPORT_MESSAGE.test(error.message ?? '')
}

// A rejection escaping the auth client at all means the request never completed — the
// client resolves `{ data, error }` for every response it actually got, including the
// ones it doesn't like. Kept beside the predicate above so both readings of "couldn't
// reach the server" live in one place.
export function thrownAsTransportFailure(error: unknown): AuthErrorLike {
	return {
		statusText: 'Fetch Error',
		message: error instanceof Error ? error.message : String(error),
	}
}

// Better Auth's `error.message` is raw English (« Invalid email or password »),
// so neither app ever shows it: the refusal is translated from its `code` or its status.
// Returns an i18n key; `fallback` is the call site's own general message for a code this
// table doesn't know.

export interface AuthRefusal extends AuthErrorLike {
	code?: string
}

export type AuthErrorKey =
	| 'auth.tooManyAttempts'
	| 'auth.invalidCredentials'
	| 'auth.passwordIncorrect'
	| 'auth.twoFactorChallengeInvalidCode'
	| 'auth.twoFactorChallengeExpired'

// One wording for every bad-code variant: telling a wrong code from an expired one or a
// used backup code helps nobody type the next one.
const CODE_KEYS: Record<string, AuthErrorKey> = {
	// Same answer whether the address exists or not: Better Auth says so for both.
	INVALID_EMAIL_OR_PASSWORD: 'auth.invalidCredentials',
	INVALID_PASSWORD: 'auth.passwordIncorrect',
	INVALID_CODE: 'auth.twoFactorChallengeInvalidCode',
	INVALID_BACKUP_CODE: 'auth.twoFactorChallengeInvalidCode',
	INVALID_OTP: 'auth.twoFactorChallengeInvalidCode',
	OTP_HAS_EXPIRED: 'auth.twoFactorChallengeInvalidCode',
	OTP_EXPIRED: 'auth.twoFactorChallengeInvalidCode',
	INVALID_TWO_FACTOR_COOKIE: 'auth.twoFactorChallengeExpired',
	TOO_MANY_ATTEMPTS: 'auth.tooManyAttempts',
	TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: 'auth.tooManyAttempts',
}

export function authErrorKey<F extends string, U extends string>(
	error: AuthRefusal,
	keys: { fallback: F; unreachable: U },
): AuthErrorKey | F | U {
	if (isTransportFailure(error)) return keys.unreachable
	// The rate limiter answers a bare 429 with no code.
	if (error.status === 429) return 'auth.tooManyAttempts'
	return (error.code && CODE_KEYS[error.code]) || keys.fallback
}
