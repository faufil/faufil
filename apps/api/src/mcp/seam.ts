// -§5 — the ONE module of the MCP endpoint that touches the rest of the
// backend: it authenticates the Agent's key and calls tRPC procedures in-process. Every
// other file in this folder goes through it and never imports `@faufil/db` or `appRouter`
// (enforced by `seam.test.ts`), so the MCP surface has no read or write path of its own:
// each call runs a procedure with its guards and its audit.

import { isAgentClosedPath } from '@faufil/domain'
import { type Context, appRouter, createCallerFactory } from '@faufil/shared'
import { TRPCError } from '@trpc/server'
import { zodToJsonSchema } from 'zod-to-json-schema'

import { resolveApiKeyContext } from '../api-key-context'
import { type CallFailure, callFailure } from './call-failure'

const createCaller = createCallerFactory(appRouter)

// `Authorization: Bearer <key>` or `x-api-key`. Read on this route only: everywhere else
// `Authorization: Bearer` is a session token (plugin `bearer`).
export function presentedAgentKey(headers: Headers): string | null {
	const direct = headers.get('x-api-key')
	if (direct) return direct
	const match = /^Bearer\s+(.+)$/i.exec(headers.get('authorization') ?? '')
	return match?.[1]?.trim() || null
}

export type AgentSession = { ctx: Context }

// Null for no key, an unknown or revoked key, a disabled Agent, or a key that is not an
// Agent's (an instance key has a closed permission list and no business here).
export async function authenticateAgent(headers: Headers): Promise<AgentSession | null> {
	const key = presentedAgentKey(headers)
	if (!key) return null
	// Rebuilt from scratch: only the key travels, never a cookie or session bearer.
	// An instance key over its limit throws (429 on tRPC); here it is refused like any
	// key that is not an Agent's, never a 500. An Agent key has no limit.
	const ctx = await resolveApiKeyContext(new Headers({ 'x-api-key': key })).catch(
		(error: unknown) => {
			if (error instanceof TRPCError && error.code === 'TOO_MANY_REQUESTS') return null
			throw error
		},
	)
	if (!ctx?.session || !ctx.agent) return null
	return { ctx }
}

type ProcedureDef = {
	type: 'query' | 'mutation' | 'subscription'
	inputs?: unknown[]
	meta?: { description?: unknown }
}
type AnyProcedure = { _def: ProcedureDef }

function procedures(): Record<string, AnyProcedure> {
	return (appRouter as unknown as { _def: { procedures: Record<string, AnyProcedure> } })._def
		.procedures
}

export type CatalogEntry = {
	path: string
	type: 'query' | 'mutation'
	description?: string
	inputSchema: unknown
}

// What an Agent can reach: no subscription (a stream would outlive the Agent being
// disabled) and none of the routers closed to Agents.
export function listProcedures(filter?: string): CatalogEntry[] {
	const needle = filter?.trim().toLowerCase()
	const entries: CatalogEntry[] = []
	for (const [path, procedure] of Object.entries(procedures())) {
		const { type } = procedure._def
		if (type === 'subscription' || isAgentClosedPath(path)) continue
		if (needle && !path.toLowerCase().includes(needle)) continue
		const input = procedure._def.inputs?.[0]
		const description = procedure._def.meta?.description
		entries.push({
			path,
			type,
			...(typeof description === 'string' ? { description } : {}),
			inputSchema: input ? zodToJsonSchema(input as never, { $refStrategy: 'none' }) : {},
		})
	}
	return entries.sort((a, b) => a.path.localeCompare(b.path))
}

export type CallResult = { ok: true; data: unknown } | CallFailure

// Calls a procedure of the catalogue. A tRPC error comes back as a value, never a throw;
// a server fault is reported and its message replaced (`callFailure`).
export async function callProcedure(
	session: AgentSession,
	path: string,
	input: unknown,
): Promise<CallResult> {
	// `hasOwn`: `constructor` or `toString` would otherwise resolve to an inherited function.
	const procedure = Object.hasOwn(procedures(), path) ? procedures()[path] : undefined
	if (!procedure || procedure._def.type === 'subscription') {
		return { ok: false, code: 'NOT_FOUND', message: `Unknown procedure: ${path}` }
	}
	if (isAgentClosedPath(path)) {
		await session.ctx.agent?.recordRefusal(path)
		return { ok: false, code: 'FORBIDDEN', message: `Procedure not available to an Agent: ${path}` }
	}
	try {
		let target: unknown = createCaller(session.ctx)
		for (const part of path.split('.')) target = (target as Record<string, unknown>)[part]
		const data = await (target as (input?: unknown) => Promise<unknown>)(input)
		return { ok: true, data }
	} catch (error) {
		return callFailure(path, error)
	}
}
