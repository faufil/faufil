// Applications are declared on the instance, never registered nor
// edited by whoever is signed in. The OAuth module's client-management routes are closed
// here, and also denied inside (`clientPrivileges` in @faufil/db/src/auth-oauth-provider.ts).
//
// A consent is withdrawn by `application.revoke`, which also deletes the tokens: the
// module's own consent routes would leave the refresh token working, so they are closed
// too. The protocol stays open (`/oauth2/authorize`, `/token`, `/consent`, `/continue`,
// `/public-client`), and so does `/oauth2/revoke`: an Application returns its own token
// there when the person signs out of it. `guardAuthRoutes` (auth-open-routes.ts) answers
// these with their own 403, ahead of the Applications allowlist.
const AUTH_PREFIX = '/api/auth'

// Matched as a prefix of the path under /api/auth, ignoring case and trailing slashes.
export const APPLICATION_CLOSED_AUTH_PATHS = [
	'/oauth2/register',
	'/oauth2/create-client',
	'/oauth2/update-client',
	'/oauth2/delete-client',
	'/oauth2/client/rotate-secret',
	'/oauth2/client/rotate-keys',
	'/oauth2/get-client',
	'/oauth2/get-clients',
	'/oauth2/update-consent',
	'/oauth2/delete-consent',
	'/admin/oauth2',
] as const

export function isClosedApplicationAuthPath(pathname: string): boolean {
	const lower = pathname.toLowerCase().replace(/\/+$/, '')
	if (!lower.startsWith(AUTH_PREFIX)) return false
	const path = lower.slice(AUTH_PREFIX.length)
	return APPLICATION_CLOSED_AUTH_PATHS.some(
		(closed) => path === closed || path.startsWith(`${closed}/`),
	)
}
