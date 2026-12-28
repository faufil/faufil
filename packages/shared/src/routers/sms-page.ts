// The `/sms` page of the App Coordination. `readLink` records nothing, so a
// messaging app that previews the link changes nothing. `confirmRecord` hands one record to the
// signed deposit, with the person who confirms as its « via »: a SOS opens its Alerte, a
// position moves the Moyen or enters its history, a message enters the fil.
import {
	base64UrlEncode,
	confirmSmsRecordInputSchema,
	isPcRole,
	readSmsLinkInputSchema,
	smsDepositResultSchema,
	smsPageSchema,
	smsReceiptSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireAssetEditScopeInOperation } from '../asset-edit-scope'
import { requireOperationMembership } from '../authorization'
import { createRateLimiter, rateLimitByUser } from '../rate-limit'
import { depositSmsRecords } from '../sms-deposit'
import { listSmsReceipts, readSmsPage, smsLinkRecord } from '../sms-page'
import { protectedProcedure } from '../trpc'

// Same pace as a relaying phone (sms-deposit.ts): far above a person confirming by hand.
const confirmLimiter = createRateLimiter({ windowMs: 60_000, max: 10 })

export const smsPageProcedures = {
	readLink: protectedProcedure
		.input(readSmsLinkInputSchema)
		.output(smsPageSchema)
		.query(({ ctx, input }) => readSmsPage(ctx.session.user.id, input.link)),

	confirmRecord: protectedProcedure
		.use(rateLimitByUser(confirmLimiter))
		.input(confirmSmsRecordInputSchema)
		.output(smsDepositResultSchema)
		.mutation(async ({ ctx, input }) => {
			const { role } = await requireOperationMembership(ctx.session, input.operationId)
			if (!isPcRole(role)) throw new TRPCError({ code: 'FORBIDDEN' })
			const found = await smsLinkRecord(input.operationId, input.link, input.recordIndex)
			if (!found) throw new TRPCError({ code: 'BAD_REQUEST', message: 'No such record' })
			// An Éditeur confirms for a Moyen they may edit, like placing it on the map.
			await requireAssetEditScopeInOperation(ctx.session, found.assetId, input.operationId)
			const encoded = base64UrlEncode(found.record.bytes)
			const [result] = await depositSmsRecords(input.operationId, ctx.session.user.id, [encoded])
			if (!result) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })
			return { ...result, index: input.recordIndex }
		}),

	receipts: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(smsReceiptSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			return listSmsReceipts(input.operationId)
		}),
}
