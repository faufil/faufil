// The instance-wide Operation detail record and the counters the list
// (instance-operation-list.ts) shares with the Organization fiche. Same split as instance-users.ts:
// neither function here calls `requireInstanceManager` nor touches the audit log. Neither
// crosses into nominative content (members with their role are structural metadata: the
// criterion is the content, not the screen); the cross-Operation Journal read does.
import {
	assets,
	count,
	db,
	eq,
	inArray,
	logEntries,
	max,
	operationMembers,
	operationOrganizations,
	operations,
	organizations,
	users,
} from '@faufil/db'
import { operationRoleSchema, operationStatusSchema, operationTypeSchema } from '@faufil/domain'
import { z } from 'zod'

import { isAgentSql } from './instance-user-views'
import { isLiveOrganization } from './live-organization'
import { countPeopleByOperation } from './person-accounts'
import { profileImage } from './profile-image'

// "Dernière activité" (the definition is written next to the query it drives): the
// `createdAt` of the Operation's most recent `log_entries` row. The one signal that covers both
// a PC operator's gestures and the field's, since almost every domain write lands a `system`
// entry there and a human narrative a `manual` one. Batched by id. Exported:
// the Organization detail record reuses this exact function for its owned Operations
// (same definition, same code): never redefine "dernière activité" a second time.
export async function lastActivityAtByOperationId(
	operationIds: string[],
): Promise<Map<string, Date>> {
	if (operationIds.length === 0) return new Map()
	const rows = await db
		.select({ operationId: logEntries.operationId, lastActivityAt: max(logEntries.createdAt) })
		.from(logEntries)
		.where(inArray(logEntries.operationId, operationIds))
		.groupBy(logEntries.operationId)
	return new Map(
		rows
			.filter((row) => row.lastActivityAt)
			.map((row) => [row.operationId, row.lastActivityAt as Date]),
	)
}

// Batched Asset/member counts for the Organisation fiche, the grouped-by-id shape of
// operation-stats.ts's `attachOperationStats`, without its participating-Organizations array.
export async function countsByOperationId(
	operationIds: string[],
): Promise<{ assetCounts: Map<string, number>; memberCounts: Map<string, number> }> {
	if (operationIds.length === 0) return { assetCounts: new Map(), memberCounts: new Map() }
	const [assetRows, memberRows] = await Promise.all([
		db
			.select({ operationId: assets.operationId, value: count() })
			.from(assets)
			.where(inArray(assets.operationId, operationIds))
			.groupBy(assets.operationId),
		countPeopleByOperation(operationIds),
	])
	return {
		assetCounts: new Map(assetRows.map((row) => [row.operationId, row.value])),
		memberCounts: new Map(memberRows.map((row) => [row.operationId, row.value])),
	}
}

export const instanceOperationOrganizationSchema = z.object({
	id: z.string(),
	name: z.string(),
})

// A minimal (id, name) list of every Organization on the instance, powering
// the list's Organization filter. Unlike listTrackerFreshness's client-side
// filter (whose dropdown options are derived from the already-loaded,
// unpaginated rows), `listInstanceOperations` is server-paginated — an
// Organization absent from the current page would otherwise be unselectable.
export async function listInstanceOperationOrganizations(): Promise<
	z.infer<typeof instanceOperationOrganizationSchema>[]
> {
	return db
		.select({ id: organizations.id, name: organizations.name })
		.from(organizations)
		.where(isLiveOrganization)
		.orderBy(organizations.name)
}

export const instanceOperationDetailSchema = z.object({
	id: z.string(),
	name: z.string(),
	status: operationStatusSchema,
	operationType: operationTypeSchema,
	owningOrganizationId: z.string().nullable(),
	organizations: z.array(
		z.object({ id: z.string(), name: z.string(), tag: z.string(), isOwner: z.boolean() }),
	),
	members: z.array(
		z.object({
			userId: z.string(),
			name: z.string().nullable(),
			email: z.string().nullable(),
			userImage: z.string().nullable(),
			isAgent: z.boolean(), // The robot in place of a photo
			role: operationRoleSchema,
		}),
	),
	assets: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			organizationId: z.string(),
			organizationName: z.string(),
		}),
	),
})

// A single Operation's detail record: every participating Organization (owner
// flagged), every member with their Operation Role, and every Asset with the
// Organization it belongs to. Deliberately NOT the Journal (its own
// Audit decision) and no position — the cross-Operation
// Supervision terrain surface keeps its own regime.
//
// Returns `null` when the Operation doesn't exist.
export async function findInstanceOperationDetail(
	operationId: string,
): Promise<z.infer<typeof instanceOperationDetailSchema> | null> {
	const [operation] = await db.select().from(operations).where(eq(operations.id, operationId))
	if (!operation) return null

	const [orgRows, memberRows, assetRows] = await Promise.all([
		db
			.select({ id: organizations.id, name: organizations.name, tag: organizations.tag })
			.from(operationOrganizations)
			.innerJoin(organizations, eq(organizations.id, operationOrganizations.organizationId))
			.where(eq(operationOrganizations.operationId, operationId)),
		db
			.select({
				userId: operationMembers.userId,
				// leftJoin so a member whose user row is gone still lists (as listManagers).
				name: users.name,
				email: users.email,
				userImage: users.image,
				isAgent: isAgentSql(),
				role: operationMembers.role,
			})
			.from(operationMembers)
			.leftJoin(users, eq(users.id, operationMembers.userId))
			.where(eq(operationMembers.operationId, operationId)),
		db
			.select({
				id: assets.id,
				name: assets.name,
				organizationId: assets.organizationId,
				organizationName: organizations.name,
			})
			.from(assets)
			.innerJoin(organizations, eq(organizations.id, assets.organizationId))
			.where(eq(assets.operationId, operationId)),
	])

	return {
		id: operation.id,
		name: operation.name,
		status: operation.status,
		operationType: operation.type,
		owningOrganizationId: operation.owningOrganizationId,
		organizations: orgRows.map((org) => ({
			...org,
			isOwner: org.id === operation.owningOrganizationId,
		})),
		members: memberRows.map((row) => ({ ...row, userImage: profileImage(row.userImage) })),
		assets: assetRows,
	}
}
