// Better Auth answers far more routes under /api/auth than Faufil uses. Its
// `organization` module, for one, would let a signed-in person create, edit or delete
// an Organization and change roles on Better Auth's own `role` column, which Faufil
// leaves unused: roles live in the tRPC layer. So /api/auth/* is an
// allowlist: what App Coordination, App Terrain and an Application really call stays
// open, everything else answers 403.
//
// Deleting an account and managing sessions go through tRPC (`account.deleteMyAccount`,
// `session.*`), which call `auth.api.*` server-side: `/delete-user` and
// `/revoke-sessions` stay closed over HTTP.
import { auth, db, eq, operationPublicLinks } from '@faufil/db'
import type { MiddlewareHandler } from 'hono'

import { isClosedApplicationAuthPath } from './application-closed-routes'

const AUTH_PREFIX = '/api/auth'

// Matched exactly on the path under /api/auth, ignoring case and trailing slashes.
export const OPEN_AUTH_PATHS = [
	'/get-session',
	'/sign-in/email',
	'/sign-in/magic-link',
	'/magic-link/verify', // the link in the email, and App Terrain's own call
	'/sign-out',
	'/request-password-reset',
	'/reset-password',
	'/update-user', // name and photo, not for a public link's session (below)
	'/change-password',
	'/two-factor/enable',
	'/two-factor/disable',
	'/two-factor/verify-totp',
	'/two-factor/verify-backup-code',
	'/two-factor/generate-backup-codes',
	// The OAuth 2.1 protocol an Application follows. Managing Applications
	// is closed in application-closed-routes.ts.
	'/oauth2/authorize',
	'/oauth2/token',
	'/oauth2/consent',
	'/oauth2/continue',
	'/oauth2/public-client',
	'/oauth2/revoke',
	'/error', // Better Auth's own page when a redirect flow fails
] as const

// `GET /reset-password/:token` is the link in the reset email: it checks the token,
// then redirects to the page that sets the new password.
const OPEN_AUTH_PATH_PREFIXES = ['/reset-password/'] as const

// Routes that change the signed-in account. The service account behind an Operation's
// public link is shared by every visitor of that link: none of them may
// rename it or put a password or 2FA on it.
export const PERSON_ONLY_AUTH_PATHS = [
	'/update-user',
	'/change-password',
	'/two-factor/enable',
	'/two-factor/disable',
	'/two-factor/generate-backup-codes',
] as const

function authSubPath(pathname: string): string | null {
	const lower = pathname.toLowerCase().replace(/\/+$/, '')
	if (lower !== AUTH_PREFIX && !lower.startsWith(`${AUTH_PREFIX}/`)) return null
	return lower.slice(AUTH_PREFIX.length)
}

export function isOpenAuthPath(pathname: string): boolean {
	const path = authSubPath(pathname)
	if (path === null) return false
	return (
		(OPEN_AUTH_PATHS as readonly string[]).includes(path) ||
		OPEN_AUTH_PATH_PREFIXES.some((prefix) => path.startsWith(prefix))
	)
}

function isPersonOnlyAuthPath(pathname: string): boolean {
	const path = authSubPath(pathname)
	return path !== null && (PERSON_ONLY_AUTH_PATHS as readonly string[]).includes(path)
}

async function isPublicLinkServiceAccount(headers: Headers): Promise<boolean> {
	const session = await auth.api.getSession({ headers })
	if (!session) return false
	const [link] = await db
		.select({ id: operationPublicLinks.id })
		.from(operationPublicLinks)
		.where(eq(operationPublicLinks.serviceUserId, session.user.id))
		.limit(1)
	return Boolean(link)
}

export const guardAuthRoutes: MiddlewareHandler = async (c, next) => {
	const pathname = new URL(c.req.url).pathname
	if (isClosedApplicationAuthPath(pathname)) {
		return c.json({ error: 'APPLICATION_ROUTES_DISABLED' }, 403)
	}
	if (!isOpenAuthPath(pathname)) {
		return c.json({ error: 'AUTH_ROUTE_CLOSED' }, 403)
	}
	if (isPersonOnlyAuthPath(pathname) && (await isPublicLinkServiceAccount(c.req.raw.headers))) {
		return c.json({ error: 'PUBLIC_LINK_ACCOUNT' }, 403)
	}
	await next()
}
