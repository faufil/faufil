// Faufil rules around `@better-auth/oauth-provider`, as a plugin of its own
// so its hooks can sit next to the module's with matchers:
//
// - before `/oauth2/authorize` and `/oauth2/consent`: refuse an Agent or a service account,
//   and ask a public Application's consent again (auth-oauth-provider.ts);
// - after an accepted `/oauth2/consent`: the accord goes to the Registre d'instance;
// - after a password change and after "sign out of every device": every Application of the
//   person loses its access. A password reset does the same from `onPasswordReset` (auth.ts),
//   where the person is known; this hook only sees the reset link.

import { APPLICATION_AUTHORIZED_AUDIT_ACTION, generateId } from '@faufil/domain'
import type { BetterAuthPlugin } from 'better-auth'
import { createAuthMiddleware, isAPIError } from 'better-auth/api'

import { revokeAllApplicationAccess } from './application-tokens'
import {
	AUTHORIZE_ENDPOINT_PATH,
	CONSENT_ENDPOINT_PATH,
	oauthAuthorizeHook,
} from './auth-oauth-provider'
import { db } from './db'
import { instanceAuditLog } from './schema'

const SIGN_OUT_EVERYWHERE_PATHS = {
	'/change-password': 'passwordChanged',
	'/revoke-sessions': 'signedOutEverywhere',
	'/revoke-other-sessions': 'signedOutEverywhere',
} as const

function signOutEverywhereReason(path: string | undefined) {
	return path && path in SIGN_OUT_EVERYWHERE_PATHS
		? SIGN_OUT_EVERYWHERE_PATHS[path as keyof typeof SIGN_OUT_EVERYWHERE_PATHS]
		: null
}

function succeeded(returned: unknown): boolean {
	return !isAPIError(returned)
}

function consentedClientId(body: unknown): string | null {
	const query = (body as { oauth_query?: unknown } | undefined)?.oauth_query
	if (typeof query !== 'string') return null
	return new URLSearchParams(query).get('client_id')
}

const afterConsent = createAuthMiddleware(async (ctx) => {
	if (ctx.body?.accept !== true || !succeeded(ctx.context.returned)) return
	const session = ctx.context.session
	const clientId = consentedClientId(ctx.body)
	if (!session || !clientId) return
	const scope = typeof ctx.body?.scope === 'string' ? ctx.body.scope : null
	await db.insert(instanceAuditLog).values({
		id: generateId(),
		actorUserId: session.user.id,
		action: APPLICATION_AUTHORIZED_AUDIT_ACTION,
		targetType: 'application',
		targetId: clientId,
		description: `Accès accordé à l'application ${clientId}`,
		metadata: { origin: 'web', ...(scope ? { scopes: scope.split(' ') } : {}) },
	})
})

const afterSignOutEverywhere = createAuthMiddleware(async (ctx) => {
	if (!succeeded(ctx.context.returned)) return
	const userId = ctx.context.session?.user.id
	const reason = signOutEverywhereReason(ctx.path)
	if (userId && reason) await revokeAllApplicationAccess(userId, reason)
})

export function applicationAccessPlugin() {
	return {
		id: 'faufil-application-access',
		hooks: {
			before: [
				{
					matcher: (ctx) =>
						ctx.path === AUTHORIZE_ENDPOINT_PATH || ctx.path === CONSENT_ENDPOINT_PATH,
					handler: oauthAuthorizeHook,
				},
			],
			after: [
				{ matcher: (ctx) => ctx.path === CONSENT_ENDPOINT_PATH, handler: afterConsent },
				{
					matcher: (ctx) => signOutEverywhereReason(ctx.path) !== null,
					handler: afterSignOutEverywhere,
				},
			],
		},
	} satisfies BetterAuthPlugin
}
