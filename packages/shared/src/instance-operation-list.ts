// The instance-wide Operation list behind instanceAdmin.listOperations: the Opérations page and
// the « Opérations ouvertes » block of the Vue d'ensemble. Neither calls `requireInstanceManager`
// nor writes the audit log: names, counts and a status are structural metadata.
import {
	and,
	assetPositions,
	assets,
	count,
	db,
	desc,
	eq,
	ilike,
	inArray,
	isNull,
	logEntries,
	lt,
	not,
	operationMembers,
	operationOrganizations,
	operations,
	organizations,
	sql,
	users,
} from '@faufil/db'
import { STALE_AFTER_MS, operationStatusSchema, operationTypeSchema } from '@faufil/domain'
import { z } from 'zod'

import { buildNextCursor, keysetPage } from './db-helpers'
import { lastActivityAtByOperationId } from './instance-operations'
import { isAgentSql } from './instance-user-views'
import { notPublicLinkServiceAccountSql } from './person-accounts'
import { profileImage } from './profile-image'

// Faces shown next to the participant count of a row.
const PARTICIPANT_FACES = 3

export const instanceOperationCursorSchema = z.object({ createdAt: z.string(), id: z.string() })

export const instanceOperationListInputSchema = z.object({
	organizationId: z.string().uuid().optional(),
	status: operationStatusSchema.optional(),
	// « Nom de l'Opération »: part of the name, any case.
	search: z.string().trim().max(200).optional(),
	limit: z.number().int().min(1).max(100).default(50),
	cursor: instanceOperationCursorSchema.nullish(),
	// `activity`: the most recent Journal entry first, one page and no cursor (the Vue d'ensemble).
	sort: z.enum(['created', 'activity']).default('created'),
})

const participantSchema = z.object({
	id: z.string(),
	name: z.string(),
	image: z.string().nullable(),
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
			owningOrganizationTag: z.string().nullable(),
			owningOrganizationLogoUrl: z.string().nullable(),
			// The people of the Operation, Agents and public-link accounts left out, and three of
			// them at most, those with a photo first.
			participantCount: z.number(),
			participants: z.array(participantSchema),
			// « Moyens à jour »: non-archived Moyens, and those fresh within `STALE_AFTER_MS`.
			// Null when the Operation is not ACTIVE.
			totalAssets: z.number().nullable(),
			freshAssets: z.number().nullable(),
			lastActivityAt: z.date().nullable(),
		}),
	),
	nextCursor: instanceOperationCursorSchema.nullable(),
	// The status chips' counts: same Organization and search, any status.
	statusCounts: z.object({ PREPARING: z.number(), ACTIVE: z.number(), CLOSED: z.number() }),
})

// `sort` defaults to `created` for direct callers too.
type ListInput = Omit<z.infer<typeof instanceOperationListInputSchema>, 'sort'> & {
	sort?: 'created' | 'activity'
}
type ListOutput = z.infer<typeof instanceOperationListOutputSchema>
type Participant = z.infer<typeof participantSchema>

// The people of each listed Operation, in one query whatever the number of rows. The photo
// filter (`profileImage`) runs here, so a person whose stored photo is not one of our uploads
// does not jump ahead of one who has a real photo.
async function participantsByOperationId(
	operationIds: string[],
): Promise<Map<string, { count: number; faces: Participant[] }>> {
	if (operationIds.length === 0) return new Map()
	const rows = await db
		.select({
			operationId: operationMembers.operationId,
			id: users.id,
			name: users.name,
			image: users.image,
		})
		.from(operationMembers)
		.innerJoin(users, eq(users.id, operationMembers.userId))
		.where(
			and(
				inArray(operationMembers.operationId, operationIds),
				notPublicLinkServiceAccountSql(operationMembers.userId),
				not(isAgentSql()),
			),
		)
		.orderBy(users.name, users.id)
	const byOperation = new Map<string, Participant[]>()
	for (const { operationId, ...person } of rows) {
		const list = byOperation.get(operationId) ?? []
		list.push({ ...person, image: profileImage(person.image) })
		byOperation.set(operationId, list)
	}
	const result = new Map<string, { count: number; faces: Participant[] }>()
	for (const [operationId, list] of byOperation) {
		const withPhoto = list.filter((person) => person.image)
		const without = list.filter((person) => !person.image)
		const faces = [...withPhoto, ...without].slice(0, PARTICIPANT_FACES)
		result.set(operationId, { count: list.length, faces })
	}
	return result
}

// Non-archived Moyens of the given ACTIVE Operations, all and fresh: the definition of the
// « Moyens à jour » tile, counted per Operation instead of for the whole instance.
export async function freshAssetsByOperationId(
	activeOperationIds: string[],
	now: Date,
): Promise<Map<string, { total: number; fresh: number }>> {
	if (activeOperationIds.length === 0) return new Map()
	const freshSince = new Date(now.getTime() - STALE_AFTER_MS).toISOString()
	const rows = await db
		.select({
			operationId: assets.operationId,
			total: count(),
			fresh:
				sql<number>`count(*) filter (where ${assetPositions.lastCapturedAt} >= ${freshSince}::timestamptz)`.mapWith(
					Number,
				),
		})
		.from(assets)
		.leftJoin(assetPositions, eq(assetPositions.assetId, assets.id))
		.where(and(inArray(assets.operationId, activeOperationIds), isNull(assets.archivedAt)))
		.groupBy(assets.operationId)
	return new Map(rows.map(({ operationId, ...counts }) => [operationId, counts]))
}

// The Operation ids an Organization participates in (owner or invited), null without a filter.
async function scopedOperationIds(organizationId: string | undefined): Promise<string[] | null> {
	if (!organizationId) return null
	const rows = await db
		.select({ operationId: operationOrganizations.operationId })
		.from(operationOrganizations)
		.where(eq(operationOrganizations.organizationId, organizationId))
	return rows.map((row) => row.operationId)
}

// `organizationId` narrows to every Operation that Organization participates in, invited ones
// included. `operations.createdAt` is `timestamptz`: the cursor travels as raw `::text` compared
// via `::timestamptz`, never round-tripped through a JS `Date` (sub-millisecond collisions).
export async function listInstanceOperations(
	input: ListInput,
	now: Date = new Date(),
): Promise<ListOutput> {
	const scopedIds = await scopedOperationIds(input.organizationId)
	// An empty `inArray` below would otherwise need its own special case.
	if (scopedIds?.length === 0) {
		return { rows: [], nextCursor: null, statusCounts: { PREPARING: 0, ACTIVE: 0, CLOSED: 0 } }
	}
	const scope = and(
		scopedIds ? inArray(operations.id, scopedIds) : undefined,
		input.search ? ilike(operations.name, `%${input.search}%`) : undefined,
	)
	const byActivity = input.sort === 'activity'
	const cursor = byActivity ? null : input.cursor

	const rows = await db
		.select({
			id: operations.id,
			name: operations.name,
			status: operations.status,
			operationType: operations.type,
			owningOrganizationId: operations.owningOrganizationId,
			owningOrganizationName: organizations.name,
			owningOrganizationTag: organizations.tag,
			owningOrganizationLogoUrl: organizations.logoUrl,
			createdAtCursor: sql<string>`${operations.createdAt}::text`,
		})
		.from(operations)
		// leftJoin: a dissolved owning Organization leaves the Operation in the list.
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
		.orderBy(
			...(byActivity
				? [
						sql`(select max(${logEntries.createdAt}) from ${logEntries} where ${logEntries.operationId} = ${operations.id}) desc nulls last`,
					]
				: []),
			desc(operations.createdAt),
			desc(operations.id),
		)
		.limit(input.limit)

	const ids = rows.map((row) => row.id)
	const activeIds = rows.filter((row) => row.status === 'ACTIVE').map((row) => row.id)
	const [lastActivity, participants, freshAssets, statusRows] = await Promise.all([
		lastActivityAtByOperationId(ids),
		participantsByOperationId(ids),
		freshAssetsByOperationId(activeIds, now),
		db
			.select({ status: operations.status, value: count() })
			.from(operations)
			.where(scope)
			.groupBy(operations.status),
	])
	const statusCounts = { PREPARING: 0, ACTIVE: 0, CLOSED: 0 }
	for (const row of statusRows) statusCounts[row.status] = row.value

	return {
		rows: rows.map(({ createdAtCursor: _drop, ...row }) => {
			const assetsNow =
				row.status === 'ACTIVE' ? (freshAssets.get(row.id) ?? { total: 0, fresh: 0 }) : null
			return {
				...row,
				participantCount: participants.get(row.id)?.count ?? 0,
				participants: participants.get(row.id)?.faces ?? [],
				totalAssets: assetsNow?.total ?? null,
				freshAssets: assetsNow?.fresh ?? null,
				lastActivityAt: lastActivity.get(row.id) ?? null,
			}
		}),
		nextCursor: byActivity
			? null
			: buildNextCursor(rows, input.limit, (last) => ({
					createdAt: last.createdAtCursor,
					id: last.id,
				})),
		statusCounts,
	}
}
