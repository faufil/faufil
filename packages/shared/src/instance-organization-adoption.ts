// The Organisations list of the instance admin: every live Organization with its state
// (rules in organization-health.ts), its members' faces and the space it uses.
// `instanceAdmin.listOrganizationAdoption` (routers/instance-admin.ts) is the thin
// `requireInstanceManager` gate on top.
import { authMembers, count, db, eq, organizations } from '@faufil/db'
import {
	type OrganizationHealth,
	organizationAdoptionSortSchema,
	organizationHealthSchema,
	organizationHealthStateSchema,
	organizationTierSchema,
	storageLimitFor,
} from '@faufil/domain'
import { z } from 'zod'

import { isLiveOrganization } from './live-organization'
import { organizationHealthAggregates, organizationHealthOf } from './organization-health'
import {
	memberFaceSchema,
	memberFacesByBetterAuthOrganizationId,
} from './organization-member-faces'
import { storageBytesByOrganization } from './storage-usage-rows'

export const instanceOrganizationAdoptionInputSchema = z.object({
	sort: organizationAdoptionSortSchema.default('risk'),
	limit: z.number().int().positive().optional(),
})

export const instanceOrganizationAdoptionRowSchema = z.object({
	id: z.string(),
	name: z.string(),
	tag: z.string(), // Shown under the name and matched by the « Nom ou tag » search
	tier: organizationTierSchema,
	logoUrl: z.string().nullable(),
	memberCount: z.number(), // Agents included; the faces leave them out
	members: z.array(memberFaceSchema),
	operationCount: z.number(),
	freshAssets: z.number(),
	totalAssets: z.number(),
	lastActivityAt: z.date().nullable(),
	health: organizationHealthSchema,
	state: organizationHealthStateSchema,
	// The space it uses (the same calculation as its Consommation page) and its limit,
	// null = no limit.
	storageBytes: z.number(),
	storageLimitBytes: z.number().nullable(),
})
export type InstanceOrganizationAdoptionRow = z.infer<typeof instanceOrganizationAdoptionRowSchema>

const HEALTH_SORT_WEIGHT: Record<OrganizationHealth, number> = { bad: 0, warn: 1, ok: 2 }

export async function listOrganizationAdoption(
	input: z.infer<typeof instanceOrganizationAdoptionInputSchema>,
): Promise<Array<InstanceOrganizationAdoptionRow>> {
	const orgRows = await db
		.select({
			id: organizations.id,
			name: organizations.name,
			tag: organizations.tag,
			tier: organizations.tier,
			logoUrl: organizations.logoUrl,
			betterAuthOrganizationId: organizations.betterAuthOrganizationId,
			createdAt: organizations.createdAt,
		})
		.from(organizations)
		.where(isLiveOrganization)

	if (orgRows.length === 0) return []

	// Members: active Better Auth membership, grouped by the Organization's Better Auth id.
	const [memberRows, faces, aggregates, storageByOrg] = await Promise.all([
		db
			.select({ organizationId: authMembers.organizationId, total: count() })
			.from(authMembers)
			.where(eq(authMembers.membershipStatus, 'ACTIVE'))
			.groupBy(authMembers.organizationId),
		memberFacesByBetterAuthOrganizationId(),
		organizationHealthAggregates(),
		storageBytesByOrganization(db),
	])
	const memberCountByBetterAuthOrgId = new Map(
		memberRows.map((row) => [row.organizationId, row.total]),
	)

	const now = new Date()
	const rows: Array<InstanceOrganizationAdoptionRow> = orgRows.map((org) => {
		const betterAuthId = org.betterAuthOrganizationId ?? ''
		return {
			id: org.id,
			name: org.name,
			tag: org.tag,
			tier: org.tier,
			logoUrl: org.logoUrl,
			memberCount: memberCountByBetterAuthOrgId.get(betterAuthId) ?? 0,
			members: faces.get(betterAuthId) ?? [],
			...organizationHealthOf(org, aggregates, now),
			storageBytes: storageByOrg.get(org.id) ?? 0,
			storageLimitBytes: storageLimitFor(org.tier),
		}
	})

	rows.sort((a, b) => {
		switch (input.sort) {
			case 'name':
				return a.name.localeCompare(b.name)
			case 'storage':
				return b.storageBytes - a.storageBytes || a.name.localeCompare(b.name)
			case 'activity':
				return (b.lastActivityAt?.getTime() ?? 0) - (a.lastActivityAt?.getTime() ?? 0)
			default: {
				const weightDiff = HEALTH_SORT_WEIGHT[a.health] - HEALTH_SORT_WEIGHT[b.health]
				if (weightDiff !== 0) return weightDiff
				// Within the same health tier: oldest last activity first
				// ("à couleur égale, la dernière activité la plus ancienne
				// d'abord"), `null` ("jamais") sorting as the oldest of all.
				return (a.lastActivityAt?.getTime() ?? 0) - (b.lastActivityAt?.getTime() ?? 0)
			}
		}
	})

	return input.limit ? rows.slice(0, input.limit) : rows
}
