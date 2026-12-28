import { db, eq, findAgent, users, verifyUserApiKey } from '@faufil/db'
import { INSTANCE_API_KEY_HEADER } from '@faufil/domain'
import { type Context, logInstanceAuditEvent } from '@faufil/shared'
import { TRPCError } from '@trpc/server'

// A call carrying `x-api-key` authenticates as that key, and only as that key:
// a cookie/bearer riding along is ignored, so a key can never borrow a human session.
// An invalid, revoked or unknown key yields no session at all (-> UNAUTHORIZED), never
// a fallback to anonymous-with-session. `session` is the key's owner, built by hand
// (there is no real session row); `ctx.apiKey` is what tells `protectedProcedure` to
// refuse it everywhere except the procedures that opted in with their permissions.
export async function resolveApiKeyContext(headers: Headers): Promise<Context | null> {
	const presented = headers.get(INSTANCE_API_KEY_HEADER)
	if (presented === null) return null

	const result = presented ? await verifyUserApiKey(presented) : null
	// A key past its hourly limit gets 429, before any work is done for it.
	if (result && 'rateLimited' in result) {
		throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'API_KEY_RATE_LIMITED' })
	}
	const verified = result
	const [owner] = verified
		? await db.select().from(users).where(eq(users.id, verified.ownerUserId))
		: []
	if (!verified || !owner) {
		return { session: null, headers, origin: 'apiKey' }
	}
	const agent = await findAgent(owner.id)
	// `disable` also disables the keys; this holds even if one slipped through.
	if (agent?.disabledAt) return { session: null, headers, origin: 'mcp' }
	const now = new Date()
	const session: Context['session'] = {
		session: {
			id: `api-key:${verified.id}`,
			token: '',
			userId: owner.id,
			createdAt: now,
			updatedAt: now,
			expiresAt: now,
		},
		user: owner,
	}
	// An Agent's key makes the Agent act, fully: no closed permission
	// list (`ctx.apiKey`), its Roles are what sorts out each call.
	if (agent) {
		const recordRefusal = (path: string) => recordAgentRefusal(owner.id, path)
		return { session, headers, origin: 'mcp', agent: { recordRefusal } }
	}
	return {
		session,
		headers,
		origin: 'apiKey',
		apiKey: { id: verified.id, permissions: verified.permissions },
	}
}

async function recordAgentRefusal(agentUserId: string, path: string): Promise<void> {
	await logInstanceAuditEvent({
		actorUserId: agentUserId,
		origin: 'mcp',
		action: 'agent.call.refused',
		targetType: 'agent',
		targetId: agentUserId,
		description: `Appel refusé à un agent : ${path}`,
		metadata: { path },
	})
}
