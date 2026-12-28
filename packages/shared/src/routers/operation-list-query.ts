import { db, desc, eq, operations } from '@faufil/db'
import { z } from 'zod'

// `operation.list` (operation.ts) had no ceiling, so the query (and
// `attachOperationStats`'s own `IN (...)` clauses right after it, one bind
// parameter per row) grew with the *instance's* total Operation count, not with
// anything the caller asked for — an unfiltered `list` past a few thousand
// Operations blew past Postgres's bind-parameter limit (08P01) and crashed
// outright. A fixed, generous cap decouples the query size from instance size
// for every caller, filtered or not.
//
// `MAX` is a safety ceiling a caller can request up to (comfortably clear of
// the parameter count that broke in production); `DEFAULT` is what every
// existing caller gets today without passing `limit` at all — every current
// caller (organization-workspace pages) scopes by `owningOrganizationId` and
// reads far fewer Operations than this per Organization.
const OPERATION_LIST_DEFAULT_LIMIT = 100
const OPERATION_LIST_MAX_LIMIT = 500

export const operationListInputSchema = z.object({
	owningOrganizationId: z.string().uuid().optional(),
	limit: z
		.number()
		.int()
		.min(1)
		.max(OPERATION_LIST_MAX_LIMIT)
		.default(OPERATION_LIST_DEFAULT_LIMIT),
})

type OperationListInput = z.infer<typeof operationListInputSchema>

export async function queryOperationList(input: OperationListInput) {
	return input.owningOrganizationId
		? await db
				.select()
				.from(operations)
				.where(eq(operations.owningOrganizationId, input.owningOrganizationId))
				.orderBy(desc(operations.createdAt))
				.limit(input.limit)
		: await db.select().from(operations).orderBy(desc(operations.createdAt)).limit(input.limit)
}
