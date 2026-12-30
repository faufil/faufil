// Better Auth React client — cookie session, no token in JS storage.
// `credentials: 'include'` is required in dev: the Vite dev server (VITE_API_URL's
// origin) and apps/api run on different ports, so the session cookie is cross-origin
// even though same-site (see apps/api's CORS/trustedOrigins config, FAUFIL_WEB_ORIGIN).
import { magicLinkClient, twoFactorClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'

import { API_URL } from './runtime-config'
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

interface AuthSession {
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

// `better-auth`'s own client type can't be named here: once a client plugin is added,
// it references a zod copy in a pnpm-hashed path TS can't import portably (TS2742).
// So this is a hand-written subset, only what this app calls.
// `oauth_query` carries an Application's signed request through sign-in, and
// `OAuthRedirect` is where the authorization continues (followed by the client itself).
type OAuthRedirect = { redirect: true; url: string }
interface AuthClient {
	signIn: {
		email: (input: {
			email: string
			password: string
			oauth_query?: string
		}) => Promise<AuthResult<AuthSession | { twoFactorRedirect: true } | OAuthRedirect>>
		magicLink: (input: { email: string; callbackURL?: string }) => Promise<
			AuthResult<{ status: boolean }>
		>
	}
	signOut: () => Promise<AuthResult<unknown>>
	getSession: () => Promise<AuthResult<AuthSession>>
	useSession: () => {
		data: AuthSession | null
		isPending: boolean
		isRefetching: boolean
		error: AuthError | null
		refetch: () => Promise<void>
	}
	requestPasswordReset: (input: { email: string; redirectTo?: string }) => Promise<
		AuthResult<{ status: boolean }>
	>
	resetPassword: (input: { newPassword: string; token: string }) => Promise<AuthResult<unknown>>
	updateUser: (input: { name?: string; image?: string | null }) => Promise<
		AuthResult<{ status: boolean }>
	>
	changePassword: (input: {
		currentPassword: string
		newPassword: string
		revokeOtherSessions?: boolean
	}) => Promise<AuthResult<{ token: string | null; user: AuthUser }>>
	twoFactor: {
		enable: (input: { password: string; issuer?: string }) => Promise<
			AuthResult<{ totpURI: string; backupCodes: string[] }>
		>
		disable: (input: { password: string }) => Promise<AuthResult<{ status: boolean }>>
		verifyTotp: (input: { code: string; oauth_query?: string }) => Promise<AuthResult<unknown>>
		verifyBackupCode: (input: { code: string; oauth_query?: string }) => Promise<
			AuthResult<unknown>
		>
		generateBackupCodes: (input: { password: string }) => Promise<
			AuthResult<{ status: boolean; backupCodes: string[] }>
		>
	}
	$fetch: <T>(
		path: string,
		options: { method: 'GET' | 'POST'; body?: object; query?: Record<string, string> },
	) => Promise<AuthResult<T>>
}

export const authClient = createAuthClient({
	baseURL: API_URL,
	fetchOptions: {
		credentials: 'include',
	},
	plugins: [magicLinkClient(), twoFactorClient()],
}) as AuthClient
