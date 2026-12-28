// An Application's authorization request, as the authorization server
// (`@better-auth/oauth-provider`, packages/db/src/auth-oauth-provider.ts) hands it to the
// login and consent pages: the original `/oauth2/authorize` parameters plus `exp`, `sig`
// and the module's `ba_*` fields, signed together.
//
// The pages keep that query string exactly as received and send it back as `oauth_query`
// on sign-in, on the two-factor code and on the consent: the server checks the signature
// against it, so a single parameter changed or reordered by the router would break it.
import {
	APPLICATION_OFFLINE_SCOPE,
	type ApplicationPermission,
	applicationPermissionSchema,
} from '@faufil/domain'

export type OAuthRequest = {
	// The signed query, without its leading `?`.
	query: string
	clientId: string
	permissions: ApplicationPermission[]
	// Scopes outside the closed list: the page refuses to show « Autoriser ».
	unknownScopes: string[]
	// Seconds since the epoch, from the signed `exp`. Null if absent.
	expiresAt: number | null
}

// The signed query of the current address, or null if it carries none.
export function readOAuthRequest(search: string): OAuthRequest | null {
	const params = new URLSearchParams(search)
	const clientId = params.get('client_id')
	if (!params.get('sig') || !clientId) return null

	const permissions: ApplicationPermission[] = []
	const unknownScopes: string[] = []
	for (const scope of (params.get('scope') ?? '').split(' ').filter(Boolean)) {
		if (scope === APPLICATION_OFFLINE_SCOPE) continue
		const permission = applicationPermissionSchema.safeParse(scope)
		if (permission.success) permissions.push(permission.data)
		else unknownScopes.push(scope)
	}
	const exp = Number(params.get('exp'))

	return {
		query: search.replace(/^\?/, ''),
		clientId,
		permissions,
		unknownScopes,
		expiresAt: Number.isFinite(exp) && exp > 0 ? exp : null,
	}
}

export function isOAuthRequestExpired(request: OAuthRequest, now = Date.now()): boolean {
	return request.expiresAt !== null && request.expiresAt * 1000 <= now
}

// The request this page load was opened with. Kept after the address changes (the
// two-factor step, a router rewrite): the browser leaves for the Application or the
// consent page with a full load, which forgets it.
let opened: OAuthRequest | null = null

export function pageOAuthRequest(): OAuthRequest | null {
	const current = readOAuthRequest(window.location.search)
	if (current) opened = current
	return current ?? opened
}

// The request the sign-in carries on. An expired one is dropped: the server would refuse
// the signature before the password, so the person could not sign in at all. They then
// land in the app, and start again from the Application.
export function liveOAuthRequest(): OAuthRequest | null {
	const request = pageOAuthRequest()
	return request && !isOAuthRequestExpired(request) ? request : null
}

// Spread into a sign-in or two-factor body. Empty outside an Application's request.
export function oauthQueryBody(): { oauth_query?: string } {
	const request = liveOAuthRequest()
	return request ? { oauth_query: request.query } : {}
}

// A full page load, so the next page reads the signed query from its own address.
export function leavePage(address: string): void {
	window.location.assign(address)
}
