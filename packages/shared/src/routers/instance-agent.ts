// Instance Manager surface for Agents: create, renew the key,
// disable, enable. Closed to Agents themselves (see `isAgentClosedPath`).
import { agents, apiKeys, createUserApiKey, db, eq, users } from '@faufil/db'
import {
	type Agent,
	agentDetailInputSchema,
	agentDetailSchema,
	agentIdInputSchema,
	agentSchema,
	agentWithKeySchema,
	createAgentInputSchema,
	generateId,
	renameAgentInputSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { disableAgent } from '../agent-disable-cleanup'
import { getAgent, listAgents } from '../agent-list'
import { requireInstanceManager } from '../authorization'
import {
	findAgentAccess,
	findAgentLiveKey,
	listAgentRecentLogEntries,
	listAgentRefusedCalls,
} from '../instance-agent-detail'
import { logInstanceAuditEvent } from '../instance-audit'
import { protectedProcedure, router } from '../trpc'
import type { Context } from '../trpc-context'

async function disableKeysOf(agentUserId: string): Promise<void> {
	await db.update(apiKeys).set({ enabled: false }).where(eq(apiKeys.referenceId, agentUserId))
}

async function createKeyFor(agentUserId: string, name: string): Promise<string> {
	// No permissions: an Agent key is not on the closed list, the Agent's Roles apply.
	// No limits either: an Agent is stopped by disabling it.
	const created = await createUserApiKey({
		userId: agentUserId,
		name,
		permissions: {},
		limits: null,
	})
	return created.key
}

async function audit(
	ctx: Context & { session: NonNullable<Context['session']> },
	action: 'agent.created' | 'agent.keyRotated' | 'agent.disabled' | 'agent.enabled',
	agent: Agent,
	label: string,
	metadata?: Record<string, unknown>,
): Promise<void> {
	await auditDescribed(ctx, action, agent, `${label} « ${agent.name} »`, metadata)
}

async function auditDescribed(
	ctx: Context & { session: NonNullable<Context['session']> },
	action: string,
	agent: Agent,
	description: string,
	metadata?: Record<string, unknown>,
): Promise<void> {
	await logInstanceAuditEvent({
		actorUserId: ctx.session.user.id,
		origin: ctx.origin,
		action,
		targetType: 'agent',
		targetId: agent.userId,
		description,
		metadata,
	})
}

export const instanceAgentRouter = router({
	list: protectedProcedure.output(z.array(agentSchema)).query(async ({ ctx }) => {
		await requireInstanceManager(ctx.session)
		return listAgents()
	}),

	// The Agent sheet. Audited on every opening, like `instanceAdmin.getUser`: it
	// shows Journal entries from several Organizations. Fail-closed: the
	// record is returned only once the audit line is written.
	get: protectedProcedure
		.input(agentDetailInputSchema)
		.output(agentDetailSchema)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			const { organizations: _summary, ...agent } = await getAgent(input.userId)
			const [organizations, key, recentLogEntries, refusedCalls] = await Promise.all([
				findAgentAccess(agent.userId, ctx.session.user.id),
				findAgentLiveKey(agent.userId),
				listAgentRecentLogEntries(agent.userId),
				listAgentRefusedCalls(agent.userId),
			])

			await logInstanceAuditEvent({
				actorUserId: ctx.session.user.id,
				origin: ctx.origin,
				action: 'instanceAgent.viewed',
				targetType: 'agent',
				targetId: agent.userId,
				description: `Consultation de la fiche de l’agent « ${agent.name} »`,
			})
			return { ...agent, key, organizations, recentLogEntries, refusedCalls }
		}),

	create: protectedProcedure
		.input(createAgentInputSchema)
		.output(agentWithKeySchema)
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)

			// Inserted directly, not through `signUpEmail`: an Agent has no login account,
			// and its address is a placeholder nothing can be delivered to (RFC 2606).
			const userId = generateId()
			await db.transaction(async (tx) => {
				await tx.insert(users).values({
					id: userId,
					name: input.name,
					email: `agent-${userId}@agent.faufil.invalid`,
					emailVerified: false,
					createdAt: new Date(),
					updatedAt: new Date(),
				})
				await tx.insert(agents).values({ userId, createdByUserId: ctx.session.user.id })
			})
			const key = await createKeyFor(userId, input.name)

			const agent = await getAgent(userId)
			await audit(ctx, 'agent.created', agent, 'Création de l’agent')
			return { ...agent, key }
		}),

	// The name the Journal shows for the Agent's actions from now on.
	rename: protectedProcedure
		.input(renameAgentInputSchema)
		.output(agentSchema)
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			const agent = await getAgent(input.agentUserId)

			await db
				.update(users)
				.set({ name: input.name, updatedAt: new Date() })
				.where(eq(users.id, agent.userId))
			await auditDescribed(
				ctx,
				'agent.renamed',
				agent,
				`Agent « ${agent.name} » renommé « ${input.name} »`,
				{ previousName: agent.name },
			)
			return { ...agent, name: input.name }
		}),

	// The clear key is in this response and nowhere else.
	rotateKey: protectedProcedure
		.input(agentIdInputSchema)
		.output(agentWithKeySchema)
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			const agent = await getAgent(input.agentUserId)
			if (agent.disabled) {
				throw new TRPCError({ code: 'CONFLICT', message: 'The Agent is disabled' })
			}

			await disableKeysOf(agent.userId)
			const key = await createKeyFor(agent.userId, agent.name)
			await audit(ctx, 'agent.keyRotated', agent, 'Nouvelle clé pour l’agent')
			return { ...agent, key }
		}),

	disable: protectedProcedure
		.input(agentIdInputSchema)
		.output(agentSchema)
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			const agent = await getAgent(input.agentUserId)

			const cancelled = await disableAgent(agent.userId, ctx.session.user.id)
			await audit(ctx, 'agent.disabled', agent, 'Désactivation de l’agent', { cancelled })
			return { ...agent, disabled: true }
		}),

	// Old keys stay disabled (rotated ones must not come back): `rotateKey` gives a new one.
	enable: protectedProcedure
		.input(agentIdInputSchema)
		.output(agentSchema)
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			const agent = await getAgent(input.agentUserId)

			await db.update(agents).set({ disabledAt: null }).where(eq(agents.userId, agent.userId))
			await audit(ctx, 'agent.enabled', agent, 'Réactivation de l’agent')
			return { ...agent, disabled: false }
		}),
})
