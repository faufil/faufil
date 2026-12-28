import { type SQL, and, db, eq, isNull, operationJoinLinks, operationMembers } from '@faufil/db'
import { TRPCError } from '@trpc/server'

import type { Context } from '../trpc-context'

// A join link's id is its own access secret (join needs nothing
// else), so operationJoinLink.list needs the same per-Organization scope
// create/revoke enforce via requireCanManageOperationMember: an Admin may see
// every participating Organization's links, an Editor only their own,
// everyone else — including a caller with no operationMembers row at all —
// gets FORBIDDEN before the query ever runs.
export async function requireJoinLinkListConditions(
	session: NonNullable<Context['session']>,
	operationId: string,
): Promise<SQL[]> {
	const [caller] = await db
		.select()
		.from(operationMembers)
		.where(
			and(
				eq(operationMembers.operationId, operationId),
				eq(operationMembers.userId, session.user.id),
			),
		)
	if (!caller || (caller.role !== 'ADMIN' && caller.role !== 'EDITOR')) {
		throw new TRPCError({ code: 'FORBIDDEN' })
	}

	const conditions = [
		eq(operationJoinLinks.operationId, operationId),
		isNull(operationJoinLinks.revokedAt),
	]
	if (caller.role === 'EDITOR') {
		if (!caller.organizationId) throw new TRPCError({ code: 'FORBIDDEN' })
		conditions.push(eq(operationJoinLinks.organizationId, caller.organizationId))
	}
	return conditions
}
