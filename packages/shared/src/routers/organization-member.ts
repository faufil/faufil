import { agents, and, authMembers, db, eq, sql, users } from '@faufil/db'
import {
	type MembershipStatus,
	type OrganizationRole,
	organizationMemberSchema,
	organizationRoleSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOrgRole } from '../authorization'
import { findLiveOrganization } from '../live-organization'
import { onlyAdminError } from '../only-admin'
import { requireOrgMembership } from '../organization-access'
import { withUserImage } from '../profile-image'
import { protectedProcedure, router } from '../trpc'
import { agentCreatorNames } from './member-agent-details'
import { withParticipatedOperations } from './organization-member-operations'

// Mirrors packages/db/src/account-deletion.ts's `findBlockingOrganizations`
// (the deleteUser last-Admin guard) at the scale of a single
// Organization instead of every Organization a leaving User belongs to: removing or
// demoting the sole ACTIVE ADMIN of a populated Organization would strand it with
// nobody left able to administer it. Being the sole member is explicitly fine, same
// exemption as the deleteUser guard — an empty-of-others Organization is left for
// operator cleanup, not held hostage.
async function assertOtherAdminRemains(
	organization: { name: string; betterAuthOrganizationId: string },
	targetUserId: string,
	action: 'remove' | 'demote',
): Promise<void> {
	const rows = await db
		.select({
			userId: authMembers.userId,
			organizationRole: authMembers.organizationRole,
			agentUserId: agents.userId,
		})
		.from(authMembers)
		.leftJoin(agents, eq(agents.userId, authMembers.userId))
		.where(
			and(
				eq(authMembers.organizationId, organization.betterAuthOrganizationId),
				eq(authMembers.membershipStatus, 'ACTIVE'),
			),
		)

	const target = rows.find((row) => row.userId === targetUserId)
	// Removing or demoting an Agent Admin is never refused by this rule.
	if (!target || target.agentUserId !== null || target.organizationRole !== 'ADMIN') return

	const others = rows.filter((row) => row.userId !== targetUserId)
	if (others.length === 0) return
	if (others.some((row) => row.agentUserId === null && row.organizationRole === 'ADMIN')) return

	throw onlyAdminError('organization', `Cannot ${action} the only Admin of ${organization.name}.`)
}

export const organizationMemberRouter = router({
	// Active members only, like organization.list's join. Any ACTIVE member.
	list: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.output(z.array(organizationMemberSchema))
		.query(async ({ ctx, input }) => {
			await requireOrgMembership(ctx.session, input.organizationId)
			const organization = await findLiveOrganization(input.organizationId)
			if (!organization) throw new TRPCError({ code: 'NOT_FOUND' })

			const rows = await db
				.select({
					id: authMembers.id,
					userId: authMembers.userId,
					role: authMembers.organizationRole,
					membershipStatus: authMembers.membershipStatus,
					createdAt: authMembers.createdAt,
					userEmail: users.email,
					userName: users.name,
					userImage: users.image,
					isAgent: sql<boolean>`${agents.userId} is not null`,
				})
				.from(authMembers)
				.innerJoin(users, eq(users.id, authMembers.userId))
				.leftJoin(agents, eq(agents.userId, authMembers.userId))
				.where(
					and(
						eq(authMembers.organizationId, organization.betterAuthOrganizationId),
						eq(authMembers.membershipStatus, 'ACTIVE'),
					),
				)
			const members = await withParticipatedOperations(input.organizationId, rows)
			const creators = await agentCreatorNames(
				rows.filter((row) => row.isAgent).map((row) => row.userId),
			)
			return members.map((row) => ({
				...withUserImage(row),
				agentCreatedByName: creators.get(row.userId) ?? null,
				organizationId: input.organizationId,
				role: row.role as OrganizationRole,
				membershipStatus: row.membershipStatus as MembershipStatus,
			}))
		}),

	// ADMIN only (was EDITOR/ADMIN): an Editor could otherwise promote
	// themselves (or anyone else) to Admin, or demote the current Admin, with no
	// role of their own that lets them do either.
	updateRole: protectedProcedure
		.input(
			z.object({
				organizationId: z.string().uuid(),
				userId: z.string(),
				role: organizationRoleSchema,
			}),
		)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN'])

			const organization = await findLiveOrganization(input.organizationId)
			if (!organization) throw new TRPCError({ code: 'NOT_FOUND' })

			// Only a demotion away from ADMIN can strand the Organization — promoting
			// (or re-affirming an existing Admin) never does.
			if (input.role !== 'ADMIN') {
				await assertOtherAdminRemains(organization, input.userId, 'demote')
			}

			await db
				.update(authMembers)
				.set({ organizationRole: input.role })
				.where(
					and(
						eq(authMembers.organizationId, organization.betterAuthOrganizationId),
						eq(authMembers.userId, input.userId),
					),
				)
		}),

	// Soft-delete (membershipStatus = 'REMOVED') — requireOrgRole/getOrgRole already
	// filter on ACTIVE, so this immediately revokes access without losing history.
	// ADMIN only (was EDITOR/ADMIN), same reasoning as updateRole above,
	// plus the last-Admin guard: removing always leaves the Organization with one
	// fewer Admin, so it applies unconditionally here (unlike updateRole's
	// role !== 'ADMIN' check).
	remove: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid(), userId: z.string() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN'])

			const organization = await findLiveOrganization(input.organizationId)
			if (!organization) throw new TRPCError({ code: 'NOT_FOUND' })

			await assertOtherAdminRemains(organization, input.userId, 'remove')

			await db
				.update(authMembers)
				.set({ membershipStatus: 'REMOVED' })
				.where(
					and(
						eq(authMembers.organizationId, organization.betterAuthOrganizationId),
						eq(authMembers.userId, input.userId),
					),
				)
		}),
})
