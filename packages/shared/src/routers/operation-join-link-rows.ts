import {
	type SQL,
	and,
	db,
	eq,
	inArray,
	logEntries,
	operationJoinLinks,
	sql,
	users,
} from '@faufil/db'
import { type JoinLinkRole, operationJoinLinkSchema } from '@faufil/domain'
import { z } from 'zod'

// list/create/revoke all return the same row: who created the link, by
// name and e-mail (a left join, `createdBy` is `set null` if that User is later
// removed), and how many distinct people joined through it.
export const joinLinkWithCreatorSchema = operationJoinLinkSchema.extend({
	createdByEmail: z.string().nullable(),
	createdByName: z.string().nullable(),
	joinedCount: z.number().int().nonnegative(),
})

export type JoinLinkWithCreator = z.infer<typeof joinLinkWithCreatorSchema>

// Arrivals are read from the Journal, where every join already writes an
// OPERATION_JOIN_LINK_JOINED entry (target = the link, author = the person), so
// joins made before this count existed are counted too. One grouped query for
// the whole list; someone who opens the same link twice counts once.
async function countArrivals(linkIds: string[]): Promise<Map<string, number>> {
	if (linkIds.length === 0) return new Map()
	const rows = await db
		.select({
			linkId: logEntries.targetId,
			joined: sql<number>`count(distinct ${logEntries.authorId})::int`,
		})
		.from(logEntries)
		.where(
			and(eq(logEntries.code, 'OPERATION_JOIN_LINK_JOINED'), inArray(logEntries.targetId, linkIds)),
		)
		.groupBy(logEntries.targetId)
	return new Map(rows.map((row) => [row.linkId ?? '', row.joined]))
}

export async function selectJoinLinksWithCreator(where: SQL | undefined) {
	const rows = await db
		.select({
			id: operationJoinLinks.id,
			operationId: operationJoinLinks.operationId,
			organizationId: operationJoinLinks.organizationId,
			role: operationJoinLinks.role,
			attachToOrganization: operationJoinLinks.attachToOrganization,
			revokedAt: operationJoinLinks.revokedAt,
			createdBy: operationJoinLinks.createdBy,
			createdAt: operationJoinLinks.createdAt,
			updatedAt: operationJoinLinks.updatedAt,
			createdByEmail: users.email,
			createdByName: users.name,
		})
		.from(operationJoinLinks)
		.leftJoin(users, eq(users.id, operationJoinLinks.createdBy))
		.where(where)
	const arrivals = await countArrivals(rows.map((row) => row.id))
	// The DB CHECK constraint (operation_join_links_role_never_admin_check)
	// guarantees `role` is never 'ADMIN', narrower than the column's own
	// operationRoleEnum type (same cast-from-DB-enum precedent as
	// operationMemberRouter.myRole).
	return rows.map(
		(row): JoinLinkWithCreator => ({
			...row,
			role: row.role as JoinLinkRole,
			joinedCount: arrivals.get(row.id) ?? 0,
		}),
	)
}
