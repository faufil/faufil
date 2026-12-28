// Who reaches a training Operation through `/v1`. Only the
// Application that created it, for the person it created it for; anything else is 404.
import { and, db, eq, operations, trainingCharacters, trainingOperations } from '@faufil/db'
import { TRPCError } from '@trpc/server'

import { protectedProcedure } from './trpc'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// Reachable only through `/v1`, which sets `ctx.application`.
export const calledByApplicationProcedure = protectedProcedure.use(({ ctx, next }) => {
	if (!ctx.application || ctx.origin !== 'application') {
		throw new TRPCError({ code: 'FORBIDDEN' })
	}
	return next({ ctx: { ...ctx, application: ctx.application } })
})

// The training Operation the calling Application created for this person, else 404.
export async function requireOwnTrainingOperation(
	executor: typeof db | Transaction,
	operationId: string,
	userId: string,
	clientId: string,
) {
	const [row] = await executor
		.select({ status: operations.status, organizationId: operations.owningOrganizationId })
		.from(trainingOperations)
		.innerJoin(operations, eq(operations.id, trainingOperations.operationId))
		.where(
			and(
				eq(trainingOperations.operationId, operationId),
				eq(trainingOperations.createdByUserId, userId),
				eq(trainingOperations.clientId, clientId),
			),
		)
	if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'No such training Operation.' })
	return row
}

// A Personnage of this Operation, else 404: a real User is never one.
export async function requireTrainingCharacter(operationId: string, userId: string) {
	const [row] = await db
		.select({ userId: trainingCharacters.userId })
		.from(trainingCharacters)
		.where(
			and(eq(trainingCharacters.operationId, operationId), eq(trainingCharacters.userId, userId)),
		)
	if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'No such character.' })
}
