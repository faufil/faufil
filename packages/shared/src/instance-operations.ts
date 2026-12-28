// instance-wide Operation list + detail record: the read models behind
// instanceAdmin.listOperations/getOperation. Same thin-router split as instance-users.ts:
// neither function here calls `requireInstanceManager` nor touches the audit log. Neither
// crosses into nominative content (members with their role are structural metadata: the
// criterion is the content, not the screen); the cross-Operation Journal read does.
import {
	and,
	assets,
	count,
	db,
	desc,
	eq,
	ilike,
	inArray,
	logEntries,
	lt,
	max,
	operationMembers,
	operationOrganizations,
	operations,
	organizations,
	sql,
	users,
} from '@faufil/db'
import { operationRoleSchema, operationStatusSchema, operationTypeSchema } from '@faufil/domain'
import { z } from 'zod'

import { buildNextCursor, keysetPage } from './db-helpers'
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

// Batched Asset/member counts, the same grouped-by-id shape as
// operation-stats.ts's `attachOperationStats` — not reused directly because
// that helper also resolves the participating-Organizations array, which the
// list below doesn't carry (only the owning Organization does; the full
// participant list is detail-record-only, see `findInstanceOperationDetail`).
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

export const instanceOperationCursorSchema = z.object({ createdAt: z.string(), id: z.string() })

export const instanceOperationListInputSchema = z.object({
	organizationId: z.string().uuid().optional(),
	status: operationStatusSchema.optional(),
	// « Nom de l'Opération »: part of the name, any case.
	search: z.string().trim().max(200).optional(),
	limit: z.number().int().min(1).max(100).default(50),
	cursor: instanceOperationCursorSchema.nullish(),
})

export const instanceOperationListOutputSchema = z.object({
	rows: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			status: operationStatusSchema,
			operationType: operationTypeSchema,
			owningOrganizationId: z.string().nullable(),
			owningOrganizationName: z.string().nullable(),
			memberCount: z.number(),
			assetCount: z.number(),
			lastActivityAt: z.date().nullable(),
		}),
	),
	nextCursor: instanceOperationCursorSchema.nullable(),
	// The status chips' counts: same Organization and search, any status.
	statusCounts: z.object({ PREPARING: z.number(), ACTIVE: z.number(), CLOSED: z.number() }),
})

// `organizationId` narrows to every Operation that Organization *participates*
// in (owner or invited) via `operationOrganizations`, including the ones it
// is invited to, matching `operation.ts`'s own `organizations` query and the "quelles
// Opérations y vivent" framing: an invited Organization's Operations matter as
// much as the ones it owns.
//
// `operations.createdAt` is `timestamptz`, so the cursor travels as
// a raw `::text` value compared via `::timestamptz`, the same sub-millisecond-
// collision-safe idiom as `instanceAdmin.listAuditLog`/`listTrackerFrames` —
// never round-tripped through a JS `Date`.
export async function listInstanceOperations(
	input: z.infer<typeof instanceOperationListInputSchema>,
): Promise<z.infer<typeof instanceOperationListOutputSchema>> {
	const cursor = input.cursor

	let scopedOperationIds: string[] | null = null
	if (input.organizationId) {
		const scopeRows = await db
			.select({ operationId: operationOrganizations.operationId })
			.from(operationOrganizations)
			.where(eq(operationOrganizations.organizationId, input.organizationId))
		scopedOperationIds = scopeRows.map((row) => row.operationId)
		// Nothing to page through for an Organization with no Operation at all —
		// an empty `inArray` below would otherwise need its own special case.
		if (scopedOperationIds.length === 0) {
			return { rows: [], nextCursor: null, statusCounts: { PREPARING: 0, ACTIVE: 0, CLOSED: 0 } }
		}
	}
	const scope = and(
		scopedOperationIds ? inArray(operations.id, scopedOperationIds) : undefined,
		input.search ? ilike(operations.name, `%${input.search}%`) : undefined,
	)

	const rows = await db
		.select({
			id: operations.id,
			name: operations.name,
			status: operations.status,
			operationType: operations.type,
			owningOrganizationId: operations.owningOrganizationId,
			owningOrganizationName: organizations.name,
			createdAtCursor: sql<string>`${operations.createdAt}::text`,
		})
		.from(operations)
		// leftJoin, not inner: `owningOrganizationId` may go null (the
		// owning Organization was dissolved) without the Operation itself
		// disappearing from this list.
		.leftJoin(organizations, eq(organizations.id, operations.owningOrganizationId))
		.where(
			and(
				input.status ? eq(operations.status, input.status) : undefined,
				scope,
				cursor
					? keysetPage(
							sql`${operations.createdAt} < ${cursor.createdAt}::timestamptz`,
							sql`${operations.createdAt} = ${cursor.createdAt}::timestamptz`,
							lt(operations.id, cursor.id),
						)
					: undefined,
			),
		)
		.orderBy(desc(operations.createdAt), desc(operations.id))
		.limit(input.limit)

	const ids = rows.map((row) => row.id)
	const [{ assetCounts, memberCounts }, lastActivityByOperation, statusRows] = await Promise.all([
		countsByOperationId(ids),
		lastActivityAtByOperationId(ids),
		db
			.select({ status: operations.status, value: count() })
			.from(operations)
			.where(scope)
			.groupBy(operations.status),
	])
	const statusCounts = { PREPARING: 0, ACTIVE: 0, CLOSED: 0 }
	for (const row of statusRows) statusCounts[row.status] = row.value

	return {
		rows: rows.map(({ createdAtCursor: _drop, ...row }) => ({
			...row,
			memberCount: memberCounts.get(row.id) ?? 0,
			assetCount: assetCounts.get(row.id) ?? 0,
			lastActivityAt: lastActivityByOperation.get(row.id) ?? null,
		})),
		nextCursor: buildNextCursor(rows, input.limit, (last) => ({
			createdAt: last.createdAtCursor,
			id: last.id,
		})),
		statusCounts,
	}
}

export const instanceOperationOrganizationSchema = z.object({
	id: z.string(),
	name: z.string(),
})

// A minimal (id, name) list of every Organization on the instance, powering
// the list's Organization filter. Unlike listTrackerFreshness's client-side
// filter (whose dropdown options are derived from the already-loaded,
// unpaginated rows), `listInstanceOperations` above is server-paginated — an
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
