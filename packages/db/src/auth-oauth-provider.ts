// Faufil as an OAuth 2.1 authorization server, so an Application (the
// QGIS plugin first) gets limited access to a person's account without ever seeing the
// password. `@better-auth/oauth-provider` does the protocol: code with PKCE, opaque tokens
// hashed at rest, refresh rotation, revocation. What it does not do on its own is here:
//
// - consent is asked again on every sign-in of a public Application: another
//   program on the same computer could pose as it, since a public client has no secret;
// - an Agent or a public link's service account cannot authorize anything;
// - Applications are declared, never registered: dynamic registration stays off and every
//   client-management route is denied here, and closed in
//   apps/api/src/application-closed-routes.ts.
//
// The routes `/api/auth/oauth2/authorize`, `/token`, `/revoke`, `/consent`, `/continue`
// and `/public-client` stay open: they are the protocol itself and the consent page's.

import { oauthProvider } from '@better-auth/oauth-provider'

import {
	APPLICATION_ACCESS_TOKEN_TTL_SECONDS,
	APPLICATION_CLIENT_SECRET_PREFIX,
	APPLICATION_REFRESH_TOKEN_TTL_SECONDS,
	APPLICATION_SCOPES,
	serverConfig,
} from '@faufil/domain'
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api'
import { eq } from 'drizzle-orm'

import { findAgent } from './agents'
import { type ClientSecretStorage, hashedClientSecretStorage } from './application-client-secret'
import { db } from './db'
import { operationPublicLinks } from './schema'
import { oauthClients } from './schema/oauth'
import { findTrainingCharacter } from './training-characters'

// App Coordination pages. Full URLs: the App Coordination is not served from the API's
// host.
const LOGIN_PAGE_PATH = '/login'
const CONSENT_PAGE_PATH = '/oauth/consent'

// The module's endpoints, under /api/auth.
export const AUTHORIZE_ENDPOINT_PATH = '/oauth2/authorize'
export const CONSENT_ENDPOINT_PATH = '/oauth2/consent'

// Prefixes make a leaked token recognizable (secret scanners, logs). Not stored.
export const APPLICATION_ACCESS_TOKEN_PREFIX = 'fat_'
export const APPLICATION_REFRESH_TOKEN_PREFIX = 'frt_'

function coordinationUrl(path: string): string {
	const origin = serverConfig().webOrigins[0] ?? 'http://localhost:5173'
	return new URL(path, origin).toString()
}

export function oauthProviderPlugin() {
	const clientSecretStorage: ClientSecretStorage = {}
	const plugin = oauthProvider({
		disableJwtPlugin: true,
		scopes: [...APPLICATION_SCOPES],
		grantTypes: ['authorization_code', 'refresh_token'],
		accessTokenExpiresIn: APPLICATION_ACCESS_TOKEN_TTL_SECONDS,
		refreshTokenExpiresIn: APPLICATION_REFRESH_TOKEN_TTL_SECONDS,
		loginPage: coordinationUrl(LOGIN_PAGE_PATH),
		consentPage: coordinationUrl(CONSENT_PAGE_PATH),
		storeTokens: 'hashed',
		// Filled in below, see hashedClientSecretStorage.
		storeClientSecret: clientSecretStorage as never,
		prefix: {
			clientSecret: APPLICATION_CLIENT_SECRET_PREFIX,
			opaqueAccessToken: APPLICATION_ACCESS_TOKEN_PREFIX,
			refreshToken: APPLICATION_REFRESH_TOKEN_PREFIX,
		},
		allowDynamicClientRegistration: false,
		// No signed-in person creates, reads, edits or deletes an Application through the
		// module's own routes. The Instance Manager declares them, server-side.
		clientPrivileges: () => false,
		resourcePrivileges: () => false,
	})
	hashedClientSecretStorage(clientSecretStorage)
	return plugin
}

async function isServiceAccount(userId: string): Promise<boolean> {
	const [link] = await db
		.select({ id: operationPublicLinks.id })
		.from(operationPublicLinks)
		.where(eq(operationPublicLinks.serviceUserId, userId))
		.limit(1)
	return Boolean(link)
}

// Only a person authorizes. An Agent never has a session (auth-agent-hooks.ts), checked
// anyway so this rule does not hang on that one.
async function refuseNonPerson(userId: string): Promise<void> {
	const notPerson =
		(await findAgent(userId)) ||
		(await findTrainingCharacter(userId)) ||
		(await isServiceAccount(userId))
	if (notPerson) {
		throw new APIError('FORBIDDEN', {
			error: 'access_denied',
			error_description: 'this account cannot authorize an application',
		})
	}
}

async function isPublicClient(clientId: unknown): Promise<boolean> {
	if (typeof clientId !== 'string' || !clientId) return false
	// The module has no `public` column: a public client is one that authenticates with
	// nothing at the token endpoint.
	const [client] = await db
		.select({ method: oauthClients.tokenEndpointAuthMethod })
		.from(oauthClients)
		.where(eq(oauthClients.clientId, clientId))
		.limit(1)
	return client?.method === 'none'
}

function requestPath(request: Request | undefined): string {
	if (!request) return ''
	try {
		return new URL(request.url).pathname
	} catch {
		return ''
	}
}

// `prompt=consent` sends the person to the consent page even when a consent is stored.
// The module itself runs `/oauth2/authorize` again once the person accepts, from inside
// `/oauth2/consent`, with this hook: that run must not ask again, or it never ends.
// `prompt=none` asks for no page at all; for a public Application that would hand out a
// code on a stored consent, so it is replaced.
function withConsentPrompt(prompt: unknown): string {
	const values = typeof prompt === 'string' ? prompt.split(' ').filter(Boolean) : []
	const kept = values.filter((value) => value !== 'none' && value !== 'consent')
	return [...kept, 'consent'].join(' ')
}

// Runs before `AUTHORIZE_ENDPOINT_PATH` and `CONSENT_ENDPOINT_PATH` only (the matcher in
// auth-application-access.ts).
export const oauthAuthorizeHook = createAuthMiddleware(async (ctx) => {
	const session = ctx.context.session ?? (await getSessionFromCtx(ctx))
	if (session) await refuseNonPerson(session.user.id)

	if (ctx.path !== AUTHORIZE_ENDPOINT_PATH) return
	const path = requestPath(ctx.request)
	if (path.endsWith(CONSENT_ENDPOINT_PATH)) return
	// A direct POST to the endpoint carries its parameters in the body, which the module
	// then reads instead of the query; every other run (GET, or the module's own run after
	// a sign-in) reads the query.
	const fromBody = ctx.method === 'POST' && path.endsWith(AUTHORIZE_ENDPOINT_PATH)
	const params = (fromBody ? ctx.body : ctx.query) as Record<string, unknown> | undefined
	if (!(await isPublicClient(params?.client_id))) return
	const rewritten = { ...params, prompt: withConsentPrompt(params?.prompt) }
	return { context: fromBody ? { body: rewritten } : { query: rewritten } }
})
