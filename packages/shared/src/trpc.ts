// Initialisation tRPC de base — `router` et `publicProcedure` sont réexportés d'ici
// pour que apps/api n'importe jamais directement `@trpc/server`, un seul point
// d'initialisation évite les instances tRPC dupliquées entre modules.
//
// `Context` ne dépend que du package générique `better-auth` (types `Session`/`User`),
// jamais de `@faufil/db` — la fonction qui produit réellement ce contexte (résolution de
// la session à partir des cookies, via l'instance Better Auth concrète) vit dans
// apps/api/src/context.ts, pas ici : ce package est aussi consommé côté client
// (apps/command/apps/field, pour le seul type `AppRouter`) et ne doit jamais traîner de
// dépendance vers une connexion serveur/DB, même indirecte.
//
// Session cookie-only pour l'instant — la résolution par header
// `Authorization: Bearer` (App Terrain, plugin `bearer`) sera ajoutée quand
// apps/field en aura effectivement besoin, pas avant.

import { AGENT_NOT_PERMITTED, SESSION_REVOKED_ERROR_CODE, isAgentClosedPath } from '@faufil/domain'
import { TRPCError, initTRPC } from '@trpc/server'

import type { CallOrigin, Context } from './trpc-context'
import { trpcErrorFormatter } from './trpc-error-formatter'

// Re-exported so callers needing the cause shape (account.ts) don't also need
// to know the formatter itself moved to its own module.
export type { LastAdminCause } from './trpc-error-formatter'

// The safe default for an unspecified origin: never `mcp`, so a missing origin is
// never misread as an agent. Used by the audit sink and by callers that read
// `ctx.origin`.
export const DEFAULT_CALL_ORIGIN = 'web' as const satisfies CallOrigin

// Normalise an optional `ctx.origin` to a concrete value, applying the safe
// default. The single place that decides "no origin means human, not agent".
export function resolveCallOrigin(origin: CallOrigin | undefined): CallOrigin {
	return origin ?? DEFAULT_CALL_ORIGIN
}

const t = initTRPC.context<Context>().create({
	errorFormatter: trpcErrorFormatter,
})

export const router = t.router
export const middleware = t.middleware
export const mergeRouters = t.mergeRouters
export const createCallerFactory = t.createCallerFactory

// Every CRUD procedure (organization/operation/team/asset) requires at least an
// authenticated session — narrows `ctx.session` to non-null for the resolver.
// Per-organization role checks (EDITOR/ADMIN for writes) are a separate layer,
// see `requireOrgRole` in ./authorization.ts.
// Closed list: a key-authenticated call is refused before any resolver runs.
// `session` carries the key's owner for the few procedures built for keys; every
// other procedure, public ones included (some read `ctx.session` optionally), must
// never see it.
const refuseApiKey = middleware(({ ctx, next }) => {
	if (ctx.apiKey) {
		throw new TRPCError({ code: 'FORBIDDEN', cause: { code: 'API_KEY_NOT_PERMITTED' } })
	}
	return next()
})

// Closed routers are refused before any resolver runs; a refusal raised deeper
// (`requireInstanceManager`) carries the same cause code. Both are audited.
// Subscriptions are closed too: an open stream would outlive the Agent being disabled.
const refuseAgent = middleware(async ({ ctx, path, type, next }) => {
	if (!ctx.agent) return next()
	if (type === 'subscription' || isAgentClosedPath(path)) {
		await ctx.agent.recordRefusal(path)
		throw new TRPCError({ code: 'FORBIDDEN', cause: { code: AGENT_NOT_PERMITTED } })
	}
	const result = await next()
	const cause = result.ok ? undefined : (result.error.cause as { code?: string } | undefined)
	if (cause?.code === AGENT_NOT_PERMITTED) await ctx.agent.recordRefusal(path)
	return result
})

// An Agent's key is never accepted by a public procedure.
const refuseAnyAgent = middleware(async ({ ctx, path, next }) => {
	if (!ctx.agent) return next()
	await ctx.agent.recordRefusal(path)
	throw new TRPCError({ code: 'FORBIDDEN', cause: { code: AGENT_NOT_PERMITTED } })
})

export const publicProcedure = t.procedure.use(refuseApiKey).use(refuseAnyAgent)

const requireSession = middleware(({ ctx, next }) => {
	if (!ctx.session) {
		if (ctx.sessionRevoked) {
			throw new TRPCError({ code: 'UNAUTHORIZED', cause: { code: SESSION_REVOKED_ERROR_CODE } })
		}
		throw new TRPCError({ code: 'UNAUTHORIZED' })
	}
	return next({ ctx: { ...ctx, session: ctx.session } })
})

// Authenticated by a session OR an instance API key. Only for procedures that
// were built to be called by a key: the resolver must check `ctx.apiKey.permissions`.
export const protectedOrApiKeyProcedure = t.procedure.use(requireSession).use(refuseAgent)

// Every CRUD procedure (organization/operation/team/asset) requires at least an
// authenticated session — narrows `ctx.session` to non-null for the resolver.
// Per-organization role checks (EDITOR/ADMIN for writes) are a separate layer,
// see `requireOrgRole` in ./authorization.ts.
//
// Closed list: a call authenticated by an instance API key never gets here,
// even though its owner could. A key reaches only `protectedOrApiKeyProcedure`s.
export const protectedProcedure = protectedOrApiKeyProcedure.use(refuseApiKey)
