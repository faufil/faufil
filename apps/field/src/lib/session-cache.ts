// The bearer token and session this app keeps in the OS Keychain/Keystore via
// `react-native-keychain`, never `AsyncStorage` (plaintext), and the in-memory copy
// every request reads. Split from auth-client.ts, which re-exports it.

import * as Keychain from 'react-native-keychain'

import type { AuthSession } from './auth-client'
import { nextStoredAuth } from './stored-auth'

const KEYCHAIN_SERVICE = 'faufil-field-session'

// Primed once at app startup (see App.tsx) before any authenticated call is
// made — `fetchOptions.auth.token` must return synchronously, so the actual
// Keychain read happens ahead of time rather than on every request.
let cachedToken: string | null = null
// The session profile (`user`/`session`) that came with that token, so
// the app has something to render immediately at a cold start even before the live
// `useSession()` check can complete (see useFieldSession/field-session.ts). Kept
// alongside `cachedToken` rather than replacing it: trpc.ts's `getAuthToken()` only
// ever needs the bare string.
let cachedSession: AuthSession | null = null
// The value last read from or written to the Keychain (`undefined` when unknown),
// so a response that changes nothing writes nothing.
let keychainValue: string | null | undefined
// Keychain writes run one after the other, in the order the in-memory state
// changed: a bare-token write never lands after the token-and-session write that
// followed it, and nothing lands after a clear.
let keychainWrites: Promise<void> = Promise.resolve()

interface CachedSessionPayload {
	token: string
	session: AuthSession
}

function isCachedSessionPayload(value: unknown): value is CachedSessionPayload {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof (value as { token?: unknown }).token === 'string' &&
		typeof (value as { session?: unknown }).session === 'object'
	)
}

export async function loadCachedToken(): Promise<void> {
	// Swallow Keychain read failures (e.g. a fresh emulator/AVD with no secure
	// lock screen configured throws here) rather than let them reject this
	// promise — App.tsx awaits it as the one gate before anything renders, so
	// an unhandled rejection would strand the user on the loading spinner
	// forever instead of just falling back to "no cached session".
	try {
		const credentials = await Keychain.getGenericPassword({ service: KEYCHAIN_SERVICE })
		if (!credentials) {
			cachedToken = null
			cachedSession = null
			keychainValue = null
			return
		}
		keychainValue = credentials.password
		// An installation from before this ticket has a bare token string in
		// this slot, not the `{token, session}` payload written below. `JSON.parse`
		// throws on that (it isn't JSON at all), which is exactly how the migration is
		// detected: fall back to reading it as the old bare token, with no session to
		// show yet — nobody gets signed out by the upgrade, they just don't get the
		// benefit of an optimistic cold start until the next successful auth response
		// re-persists it in the new shape.
		let parsed: unknown
		try {
			parsed = JSON.parse(credentials.password)
		} catch {
			parsed = null
		}
		if (isCachedSessionPayload(parsed)) {
			cachedToken = parsed.token
			cachedSession = parsed.session
		} else {
			cachedToken = credentials.password
			cachedSession = null
		}
	} catch {
		cachedToken = null
		cachedSession = null
		keychainValue = undefined
	}
}

// Reused by src/lib/trpc.ts, which authenticates the same way but through its
// own fetch (tRPC's `httpBatchLink`, not the auth client).
export function getAuthToken(): string | null {
	return cachedToken
}

// Read by useFieldSession() — never written from there. The one thing that mutates
// this module's Keychain-backed state is auth-client.ts's `onSuccess` (through
// `recordAuthResponse`) and `clearFieldSessionCache`.
export function getCachedSession(): AuthSession | null {
	return cachedSession
}

function keychainPayload(): string | null {
	if (cachedToken === null) return null
	if (cachedSession === null) return cachedToken
	const payload: CachedSessionPayload = { token: cachedToken, session: cachedSession }
	return JSON.stringify(payload)
}

// Queues a write of the current in-memory state. The value is taken now, so the queue
// replays the states in order even when a write is still in progress.
function writeKeychain(): Promise<void> {
	const value = keychainPayload()
	keychainWrites = keychainWrites.then(async () => {
		if (value === keychainValue) return
		try {
			if (value === null) {
				await Keychain.resetGenericPassword({ service: KEYCHAIN_SERVICE })
			} else {
				await Keychain.setGenericPassword('session', value, { service: KEYCHAIN_SERVICE })
			}
			keychainValue = value
		} catch {
			keychainValue = undefined
		}
	})
	return keychainWrites
}

// What auth-client.ts's `onSuccess` does with each response.
export function recordAuthResponse(response: {
	sentToken: string | null
	headerToken: string | null
	data: unknown
}): Promise<void> {
	const next = nextStoredAuth(
		{ token: cachedToken, session: cachedSession },
		{
			sentToken: response.sentToken,
			headerToken: response.headerToken,
			session: extractAuthSession(response.data),
		},
	)
	if (!next) return keychainWrites
	cachedToken = next.token
	cachedSession = next.session
	return writeKeychain()
}

async function clearToken(): Promise<void> {
	cachedToken = null
	cachedSession = null
	await writeKeychain()
}

// Exported so useFieldSession() can clear the cache on its own arbitration (a
// genuine 401, or a clean "no session" answer — see field-session.ts) without going
// through the full `signOut()` flow, which also calls the network endpoint: that call
// would itself need a Liaison this exact situation may not have.
export async function clearFieldSessionCache(): Promise<void> {
	await clearToken()
}

function extractAuthSession(data: unknown): AuthSession | null {
	if (
		typeof data === 'object' &&
		data !== null &&
		'user' in data &&
		'session' in data &&
		(data as { user: unknown }).user &&
		(data as { session: unknown }).session
	) {
		return data as AuthSession
	}
	return null
}
