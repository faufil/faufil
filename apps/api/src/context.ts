// Résout la session tRPC à partir de la requête Hono — implémentation concrète du
// type `Context` de @faufil/shared. Vit ici (pas dans @faufil/shared) parce que c'est le
// seul endroit qui a besoin de connaître à la fois l'instance Better Auth réelle
// (@faufil/db) et la requête Hono brute ; @faufil/shared reste consommable côté client
// sans jamais dépendre de @faufil/db.
//
// Cookie httpOnly (App PC) et header `Authorization: Bearer` (App Terrain,
// plugin `bearer`) sont tous deux résolus par `auth.api.getSession`, qui lit l'un ou
// l'autre selon ce que porte la requête.

import { auth } from '@faufil/db'
import type { Context } from '@faufil/shared'
import { extractPresentedSessionToken, isRevokedSessionToken } from '@faufil/shared'
import type { FetchCreateContextFnOptions } from '@trpc/server/adapters/fetch'

import { resolveApiKeyContext } from './api-key-context'

export async function createContext(opts: FetchCreateContextFnOptions): Promise<Context> {
	const apiKeyContext = await resolveApiKeyContext(opts.req.headers)
	if (apiKeyContext) return apiKeyContext

	const session = await auth.api.getSession({ headers: opts.req.headers })

	// Better Auth répond `null` aussi bien pour "jamais eu
	// de session" que pour "session tuée par une révocation" : les deux ne sont
	// distinguables qu'en consultant la pierre tombale, ce que `protectedProcedure`
	// (packages/shared/src/trpc.ts) a besoin de savoir pour répondre `SESSION_REVOKED`
	// plutôt qu'un `401` nu. Le lookup ne tourne que sur ce chemin déjà anormal
	// (aucune session trouvée), jamais sur le chemin heureux.
	let sessionRevoked = false
	if (!session) {
		const token = extractPresentedSessionToken(opts.req.headers)
		if (token) sessionRevoked = await isRevokedSessionToken(token)
	}

	// Carried through so `tracker.report` can read its per-Tracker secret
	// header (device auth, not a session cookie). Cookie session resolution above is
	// unchanged; a Tracker request simply has no session.
	//
	// Every request over this HTTP transport is an interactive human
	// one (App PC / App Terrain); the agent path is the coming MCP server,
	// which builds its own Context with `origin: 'mcp'` and never comes through here.
	// We can't yet reliably split App PC from App Terrain, and we chose not to
	// invent that signal — so we stamp a single non-`mcp` origin, which is all the
	// audit log needs to tell agent reads apart from human ones.
	return { session, headers: opts.req.headers, origin: 'web', sessionRevoked }
}
