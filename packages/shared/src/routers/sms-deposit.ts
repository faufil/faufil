// `sms.depositRecords`, the door through which a phone with internet hands
// over the records it received by SMS (its own go through the usual queue).
import { and, assignments, db, eq, isNull } from '@faufil/db'
import { depositSmsRecordsInputSchema, smsDepositResultSchema } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationMembership } from '../authorization'
import { createRateLimiter, rateLimitByUser } from '../rate-limit'
import { depositSmsRecords } from '../sms-deposit'
import { protectedProcedure } from '../trpc'

// A phone deposits once its network is back, then retries what failed: 10 calls of 30 records
// a minute is far above a real relay, and keeps a forger from trying keys at speed.
const depositLimiter = createRateLimiter({ windowMs: 60_000, max: 10 })

// Only a person assigned in the Operation deposits: she is the « via » of what she hands over.
async function requireAssigned(userId: string, operationId: string) {
	const [row] = await db
		.select({ id: assignments.id })
		.from(assignments)
		.where(
			and(
				eq(assignments.operationId, operationId),
				eq(assignments.userId, userId),
				isNull(assignments.endedAt),
			),
		)
		.limit(1)
	if (!row) throw new TRPCError({ code: 'FORBIDDEN', message: 'No active Assignment' })
}

export const smsDepositProcedures = {
	depositRecords: protectedProcedure
		.use(rateLimitByUser(depositLimiter))
		.input(depositSmsRecordsInputSchema)
		.output(z.array(smsDepositResultSchema))
		.mutation(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			await requireAssigned(ctx.session.user.id, input.operationId)
			return depositSmsRecords(input.operationId, ctx.session.user.id, input.records)
		}),
}
