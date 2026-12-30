// The Organization fiche behind instanceAdmin.getOrganization; the router does the
// `requireInstanceManager` check. Not audited: members with their role, owned Operations and
// invite bookkeeping are structural metadata, not the Journal.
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
import { type OrganizationRole, resolveOrganizationProvisioningInviteStatus } from '@faufil/domain'

import { freshAssetsByOperationId } from './instance-operation-list'
import { countsByOperationId, lastActivityAtByOperationId } from './instance-operations'
import type { InstanceOrganizationDetail } from './instance-organization-detail-schema'
import { isAgentSql } from './instance-user-views'
import { lastSessionAtByUserId } from './instance-users'
import { findLiveOrganization } from './live-organization'
import { organizationHealthAggregates, organizationHealthOf } from './organization-health'
import { profileImage } from './profile-image'
import { trialOrganizationDeletionDate } from './trial-organization-retention'

// Its members with their Organization Role, the Operations it *owns* (the Operation listing is
// the participating-scope view), and the invite(s) that produced it (zero or one in practice).
// Returns `null` when the Organization doesn't exist.
export async function findInstanceOrganizationDetail(
	organizationId: string,
): Promise<InstanceOrganizationDetail | null> {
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
				createdByImage: users.image,
				createdAt: organizationProvisioningInvites.createdAt,
			})
			.from(organizationProvisioningInvites)
			.leftJoin(users, eq(users.id, organizationProvisioningInvites.createdBy))
			.where(eq(organizationProvisioningInvites.organizationId, organizationId))
			.orderBy(desc(organizationProvisioningInvites.createdAt)),
	])

	const operationIds = operationRows.map((row) => row.id)
	const activeIds = operationRows.filter((row) => row.status === 'ACTIVE').map((row) => row.id)
	const now = new Date()
	const [lastActivityByOperation, { memberCounts }, lastSessionByUser, assetsNow, aggregates] =
		await Promise.all([
			lastActivityAtByOperationId(operationIds),
			countsByOperationId(operationIds),
			lastSessionAtByUserId(memberRows.map((row) => row.userId)),
			freshAssetsByOperationId(activeIds, now),
			organizationHealthAggregates(org.id),
		])
	const { health, state, lastActivityAt } = organizationHealthOf(org, aggregates, now)

	return {
		id: org.id,
		name: org.name,
		tag: org.tag,
		tier: org.tier,
		logoUrl: org.logoUrl,
		createdAt: org.createdAt,
		health,
		state,
		lastActivityAt,
		trialDeletionAt: trialOrganizationDeletionDate(org.tier, operationRows),
		blockedAt: org.blockedAt,
		// authMembers.organizationRole is a plain text column, not a pg enum.
		members: memberRows.map((row) => ({
			...row,
			role: row.role as OrganizationRole,
			userImage: profileImage(row.userImage),
			lastSessionAt: lastSessionByUser.get(row.userId) ?? null,
		})),
		operations: operationRows.map(({ closedAt: _closedAt, ...row }) => {
			const active = row.status === 'ACTIVE'
			const counts = assetsNow.get(row.id) ?? { total: 0, fresh: 0 }
			return {
				...row,
				lastActivityAt: lastActivityByOperation.get(row.id) ?? null,
				memberCount: memberCounts.get(row.id) ?? 0,
				totalAssets: active ? counts.total : null,
				freshAssets: active ? counts.fresh : null,
			}
		}),
		provisioningInvites: inviteRows.map((row) => ({
			id: row.id,
			status: resolveOrganizationProvisioningInviteStatus(row, now),
			createdByEmail: row.createdByEmail,
			createdByName: row.createdByName,
			createdByImage: profileImage(row.createdByImage),
			createdAt: row.createdAt,
		})),
	}
}
