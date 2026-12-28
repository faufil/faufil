// instance-wide Organization detail record: the read model behind
// instanceAdmin.getOrganization. Same thin-router split as instance-users.ts: this function
// neither calls `requireInstanceManager` nor touches the audit log. As for the Operation
// record, members with their Organization Role, owned Operations (structural metadata, not
// the Journal) and provisioning-invite bookkeeping stay unaudited, until the fiche shows
// something nominative beyond names and roles (the content is the criterion).
import {
	and,
	authMembers,
	db,
	desc,
	eq,
	operations,
	organizationProvisioningInvites,
	users,
} from '@faufil/db'
import {
	type OrganizationRole,
	operationStatusSchema,
	operationTypeSchema,
	organizationProvisioningInviteStatusSchema,
	organizationRoleSchema,
	organizationTierSchema,
	resolveOrganizationProvisioningInviteStatus,
} from '@faufil/domain'
import { z } from 'zod'

import { countsByOperationId, lastActivityAtByOperationId } from './instance-operations'
import { isAgentSql } from './instance-user-views'
import { lastSessionAtByUserId } from './instance-users'
import { findLiveOrganization } from './live-organization'
import { profileImage } from './profile-image'
import { trialOrganizationDeletionDate } from './trial-organization-retention'

export const instanceOrganizationDetailSchema = z.object({
	id: z.string(),
	name: z.string(),
	tag: z.string(),
	tier: organizationTierSchema,
	createdAt: z.date(),
	// Date de suppression prévue d'une Organisation `TRIAL` clôturée.
	trialDeletionAt: z.date().nullable(),
	blockedAt: z.date().nullable(),
	members: z.array(
		z.object({
			userId: z.string(),
			name: z.string().nullable(),
			email: z.string().nullable(),
			userImage: z.string().nullable(),
			isAgent: z.boolean(), // The robot in place of a photo
			role: organizationRoleSchema,
			lastSessionAt: z.date().nullable(), // « Dernière session »
		}),
	),
	operations: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			status: operationStatusSchema,
			operationType: operationTypeSchema,
			lastActivityAt: z.date().nullable(),
			memberCount: z.number(),
		}),
	),
	provisioningInvites: z.array(
		z.object({
			id: z.string(),
			status: organizationProvisioningInviteStatusSchema,
			createdByEmail: z.string().nullable(),
			createdByName: z.string().nullable(), // « Créée … par invitation de … »
			createdAt: z.date(),
		}),
	),
})

// A single Organization's detail record for an Instance Manager member of no Organization: its
// members with their Organization Role, the Operations it *owns* (the Operation listing is the
// participating-scope view; the menu-⋯ "fiche" is ownership only), and the provisioning
// invite(s) that produced it (zero or one in practice, modelled as an array).
//
// Returns `null` when the Organization doesn't exist.
export async function findInstanceOrganizationDetail(
	organizationId: string,
): Promise<z.infer<typeof instanceOrganizationDetailSchema> | null> {
	const org = await findLiveOrganization(organizationId)
	if (!org) return null

	const [memberRows, operationRows, inviteRows] = await Promise.all([
		// authMembers.organizationId is Better Auth's own text id, not this Organization's uuid:
		// the betterAuthOrganizationId join of instance-users.ts, walked the other way.
		db
			.select({
				userId: authMembers.userId,
				name: users.name,
				email: users.email,
				userImage: users.image,
				isAgent: isAgentSql(),
				role: authMembers.organizationRole,
			})
			.from(authMembers)
			.leftJoin(users, eq(users.id, authMembers.userId))
			.where(
				and(
					eq(authMembers.organizationId, org.betterAuthOrganizationId),
					eq(authMembers.membershipStatus, 'ACTIVE'),
				),
			),
		db
			.select({
				id: operations.id,
				name: operations.name,
				status: operations.status,
				operationType: operations.type,
				closedAt: operations.closedAt,
			})
			.from(operations)
			.where(eq(operations.owningOrganizationId, organizationId)),
		db
			.select({
				id: organizationProvisioningInvites.id,
				usedAt: organizationProvisioningInvites.usedAt,
				revokedAt: organizationProvisioningInvites.revokedAt,
				expiresAt: organizationProvisioningInvites.expiresAt,
				createdByEmail: users.email,
				createdByName: users.name,
				createdAt: organizationProvisioningInvites.createdAt,
			})
			.from(organizationProvisioningInvites)
			.leftJoin(users, eq(users.id, organizationProvisioningInvites.createdBy))
			.where(eq(organizationProvisioningInvites.organizationId, organizationId))
			.orderBy(desc(organizationProvisioningInvites.createdAt)),
	])

	const operationIds = operationRows.map((row) => row.id)
	const [lastActivityByOperation, { memberCounts }, lastSessionByUser] = await Promise.all([
		lastActivityAtByOperationId(operationIds),
		countsByOperationId(operationIds),
		lastSessionAtByUserId(memberRows.map((row) => row.userId)),
	])
	const now = new Date()

	return {
		id: org.id,
		name: org.name,
		tag: org.tag,
		tier: org.tier,
		createdAt: org.createdAt,
		trialDeletionAt: trialOrganizationDeletionDate(org.tier, operationRows),
		blockedAt: org.blockedAt,
		// authMembers.organizationRole is a plain text column (not a pg enum) —
		// same cast instance-users.ts's own query relies on.
		members: memberRows.map((row) => ({
			...row,
			role: row.role as OrganizationRole,
			userImage: profileImage(row.userImage),
			lastSessionAt: lastSessionByUser.get(row.userId) ?? null,
		})),
		operations: operationRows.map(({ closedAt: _closedAt, ...row }) => ({
			...row,
			lastActivityAt: lastActivityByOperation.get(row.id) ?? null,
			memberCount: memberCounts.get(row.id) ?? 0,
		})),
		provisioningInvites: inviteRows.map((row) => ({
			id: row.id,
			status: resolveOrganizationProvisioningInviteStatus(row, now),
			createdByEmail: row.createdByEmail,
			createdByName: row.createdByName,
			createdAt: row.createdAt,
		})),
	}
}
