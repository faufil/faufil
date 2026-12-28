// Better Auth client for a bare RN app — no cookie jar, so this can't reuse
// App PC's cookie-session approach (apps/command/src/lib/auth-client.ts).
// Uses Better Auth's own Bearer plugin instead (server-side: `bearer()` in
// packages/db/src/auth.ts): the server echoes a `set-auth-token` response
// header, which is cached here and replayed as `Authorization: Bearer <token>`
// on every subsequent request. Token and session persisted to the OS
// Keychain/Keystore by session-cache.ts.

import { magicLinkClient, twoFactorClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
import { createContext, useContext } from 'react'

import { createTimeoutFetch } from './fetch-timeout'
import type { ServerProfile } from './server-profile'
import {
	clearFieldSessionCache,
	getAuthToken,
	getCachedSession,
	loadCachedToken,
	recordAuthResponse,
} from './session-cache'

export { clearFieldSessionCache, getAuthToken, getCachedSession, loadCachedToken }

interface AuthUser {
	id: string
	name: string
	email: string
	emailVerified: boolean
	image: string | null
	twoFactorEnabled: boolean | null
	createdAt: Date
	updatedAt: Date
}

export interface AuthSession {
	user: AuthUser
	session: { id: string; userId: string; expiresAt: Date; token: string }
}

interface AuthError {
	message?: string
	code?: string
	status: number
	statusText: string
}

interface AuthResult<T> {
	data: T | null
	error: AuthError | null
}

type TwoFactorVerifyResult = AuthResult<{ token: string; user: AuthUser } | { status: boolean }>

// Same TS2742 workaround as apps/command/src/lib/auth-client.ts: this
// monorepo resolves more than one physical `better-auth` install, so the
// library's own inferred client type can't be portably named here. Hand-written
// subset — only what this app actually calls.
export interface AuthClient {
	signIn: {
		email: (input: {
			email: string
			password: string
		}) => Promise<AuthResult<AuthSession | { twoFactorRedirect: true }>>
		// `metadata.client: 'field'` is how packages/db/src/auth.ts's shared
		// `sendMagicLink` callback tells this app's request apart from App PC's
		// — App PC passes `callbackURL` instead, which this app never does.
		magicLink: (input: {
			email: string
			metadata?: Record<string, unknown>
		}) => Promise<AuthResult<{ status: boolean }>>
	}
	// Verifies the magic-link email's token (useMagicLinkDeepLink.ts). No `callbackURL`,
	// so it returns the session directly instead of a web redirect, or
	// `twoFactorRedirect` for an account with 2FA, like `signIn.email`. `query`
	// because the endpoint is a GET (Better Auth's shape), unlike `signIn.magicLink`.
	magicLink: {
		verify: (input: {
			query: { token: string }
		}) => Promise<AuthResult<AuthSession | { twoFactorRedirect: true }>>
	}
	signOut: () => Promise<AuthResult<unknown>>
	// A one-shot read that does **not** publish to the reactive session store
	// below. Reach for `useSession().refetch()` instead whenever the point is to make
	// the UI follow a session obtained outside a `signIn.*` call (a verified magic
	// link, say): Better Auth only re-runs that store for a hard-coded allowlist of
	// request paths, and `/get-session` is not on it — so this call leaves the
	// navigator rendering the logged-out stack over a perfectly good session.
	getSession: () => Promise<AuthResult<AuthSession>>
	useSession: () => {
		data: AuthSession | null
		isPending: boolean
		isRefetching: boolean
		error: AuthError | null
		refetch: () => Promise<void>
	}
	// The forgot/reset password calls App Coordination also makes. `redirectTo` is App
	// Terrain's verified https address.
	requestPasswordReset: (input: { email: string; redirectTo?: string }) => Promise<
		AuthResult<{ status: boolean }>
	>
	resetPassword: (input: { newPassword: string; token: string }) => Promise<AuthResult<unknown>>
	// Only the challenge-completion calls this app needs — enable/disable/
	// generateBackupCodes stay out of scope (ProfileScreen.tsx's existing
	// read-only 2FA scoping; management happens in App PC).
	// The profile photo: an address from `POST /api/uploads`, or null to remove it.
	updateUser: (input: { image: string | null }) => Promise<AuthResult<{ status: boolean }>>
	twoFactor: {
		verifyTotp: (input: { code: string; trustDevice?: boolean }) => Promise<TwoFactorVerifyResult>
		verifyBackupCode: (input: {
			code: string
			trustDevice?: boolean
			disableSession?: boolean
		}) => Promise<TwoFactorVerifyResult>
	}
}

// The bearer token a request left with, from the `Authorization` header better-fetch
// built from `fetchOptions.auth` below.
function sentBearerToken(headers: Headers | undefined): string | null {
	const header = headers?.get('authorization') ?? ''
	return header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() || null : null
}

// One `authClient` per server profile rather than a fixed module
// singleton — App.tsx recreates it (and remounts everything under it) when
// the user switches server on the login screen. The Keychain-cached token
// (session-cache.ts) stays a single slot shared across profiles by design: switching
// server clears it rather than keeping one session per profile, so a stale
// prod token never lingers on a device that's just switched to Hors-ligne.
export function createFieldAuthClient(profile: ServerProfile): AuthClient {
	return createAuthClient({
		baseURL: profile.apiUrl,
		// The same 15s ceiling as the tRPC client (trpc.ts),
		// the same `REQUEST_TIMEOUT_MS`, not a second one to keep in sync. Without
		// it, RN's `fetch`/`XMLHttpRequest` never times out on its own, so a cold
		// start with a dead server (transport up, nothing answering) would leave
		// `useSession()` pending forever — the splash screen with no way out this
		// ticket exists to close.
		customFetchImpl: createTimeoutFetch(fetch),
		fetchOptions: {
			headers: { Origin: profile.requestOrigin },
			auth: {
				type: 'Bearer',
				token: () => getAuthToken() ?? '',
			},
			// Every response this client's fetch resolves successfully passes
			// through here, including `useSession()`'s own internal `/get-session`
			// poll (see session-atom.mjs), `signIn.email`, `magicLink.verify` and
			// `twoFactor.verify*` — so caching the session alongside its token needs
			// no per-call-site wiring. The token and the session rarely come in
			// the same response (a password or 2FA sign-in sends the token, the
			// `/get-session` after it the session), so each is kept from whichever
			// response carries it: see stored-auth.ts.
			onSuccess: (ctx) => {
				void recordAuthResponse({
					sentToken: sentBearerToken(ctx.request.headers as Headers | undefined),
					headerToken: ctx.response.headers.get('set-auth-token'),
					data: ctx.data,
				})
			},
		},
		plugins: [magicLinkClient(), twoFactorClient()],
	}) as AuthClient
}

export async function signOut(client: AuthClient): Promise<void> {
	await client.signOut()
	await clearFieldSessionCache()
}

// Provided by App.tsx, scoped to the currently active server profile.
const AuthClientContext = createContext<AuthClient | null>(null)
export const AuthClientProvider = AuthClientContext.Provider

export function useAuthClient(): AuthClient {
	const client = useContext(AuthClientContext)
	if (!client) throw new Error('useAuthClient() called outside <AuthClientProvider>')
	return client
}
