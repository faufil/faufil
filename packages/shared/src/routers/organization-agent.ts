// An Organization Admin brings an Agent into their Organization: an
// ACTIVE membership, no emailed invitation. Removal and role changes go through
// `organizationMember`, like any member.
import { agents, and, asc, authMembers, db, eq, isNull, users } from '@faufil/db'
import { addOrganizationAgentInputSchema, availableAgentSchema, generateId } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOrgRole } from '../authorization'
import { logInstanceAuditEvent } from '../instance-audit'
import { findLiveOrganization } from '../live-organization'
import { roleLabel } from '../role-label'
import { protectedProcedure, router } from '../trpc'

export const organizationAgentRouter = router({
	listAvailable: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.output(z.array(availableAgentSchema))
		.query(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN'])
			return db
				.select({ id: agents.userId, name: users.name })
				.from(agents)
				.innerJoin(users, eq(users.id, agents.userId))
				.where(isNull(agents.disabledAt))
				.orderBy(asc(users.name))
		}),

	add: protectedProcedure
		.input(addOrganizationAgentInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN'])

			const organization = await findLiveOrganization(input.organizationId)
			if (!organization) throw new TRPCError({ code: 'NOT_FOUND' })

			const [agent] = await db
				.select({ id: agents.userId, name: users.name })
				.from(agents)
				.innerJoin(users, eq(users.id, agents.userId))
				.where(and(eq(agents.userId, input.agentUserId), isNull(agents.disabledAt)))
			if (!agent) throw new TRPCError({ code: 'NOT_FOUND', message: 'Agent not found' })

			const membership = and(
				eq(authMembers.organizationId, organization.betterAuthOrganizationId),
				eq(authMembers.userId, agent.id),
			)
			const [existing] = await db.select().from(authMembers).where(membership)
			if (existing?.membershipStatus === 'ACTIVE') {
				throw new TRPCError({ code: 'CONFLICT', message: 'The Agent is already a member' })
			}

			const values = { organizationRole: input.role, membershipStatus: 'ACTIVE' }
			if (existing) {
				await db.update(authMembers).set(values).where(membership)
			} else {
				await db.insert(authMembers).values({
					id: generateId(),
					organizationId: organization.betterAuthOrganizationId,
					userId: agent.id,
					createdAt: new Date(),
					...values,
				})
			}

			await logInstanceAuditEvent({
				actorUserId: ctx.session.user.id,
				origin: ctx.origin,
				action: 'agent.joinedOrganization',
				targetType: 'agent',
				targetId: agent.id,
				description: `Entrée de l’agent « ${agent.name} » dans ${organization.name} (${roleLabel(input.role)})`,
				metadata: { organizationId: organization.id, role: input.role },
			})
		}),
})
