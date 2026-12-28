import { and, db, eq, operationMembers } from '@faufil/db'
import { TRPCError } from '@trpc/server'

import { rejectPublicLinkServiceUser } from './public-link-service-account'

export type OperationMemberRow = typeof operationMembers.$inferSelect

export async function findOperationMember(
	operationId: string,
	userId: string,
): Promise<OperationMemberRow | undefined> {
	const [row] = await db
		.select()
		.from(operationMembers)
		.where(and(eq(operationMembers.operationId, operationId), eq(operationMembers.userId, userId)))
	return row
}

// Only a person on the Operation's roster can join a Moyen's crew. Called by
// every path a coordinator uses to create an Assignment, after the public-link check
// those paths already ran.
export async function requireAssignableUser(operationId: string, userId: string): Promise<void> {
	await rejectPublicLinkServiceUser(userId)
	if (!(await findOperationMember(operationId, userId))) {
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: 'The user is not a member of this Operation',
		})
	}
}
