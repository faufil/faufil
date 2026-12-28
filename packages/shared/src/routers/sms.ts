// The team's SMS number, seen and changed by Admins only (so it stays out
// of `operationSchema`, read by every member), the deposit of a link's records, and the
// `/sms` page.
import { db, eq, operations } from '@faufil/db'
import { teamSmsSettingsSchema, updateTeamSmsSettingsInputSchema } from '@faufil/domain'
import { z } from 'zod'

import { requireOperationRole } from '../authorization'
import { requireRow } from '../db-helpers'
import { logSystemEvent } from '../system-journal'
import { teamSmsColumns } from '../team-sms-columns'
import { describeTeamSmsChanges } from '../team-sms-journal'
import { protectedProcedure, router } from '../trpc'
import { smsDepositProcedures } from './sms-deposit'
import { smsPageProcedures } from './sms-page'

async function readTeamSms(operationId: string) {
	const [row] = await db
		.select(teamSmsColumns)
		.from(operations)
		.where(eq(operations.id, operationId))
	return requireRow(row)
}

export const smsRouter = router({
	teamSettings: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(teamSmsSettingsSchema)
		.query(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN'])
			return readTeamSms(input.operationId)
		}),

	updateTeamSettings: protectedProcedure
		.input(updateTeamSmsSettingsInputSchema)
		.output(teamSmsSettingsSchema)
		.mutation(async ({ ctx, input }) => {
			const { operationId, ...changes } = input
			await requireOperationRole(ctx.session, operationId, ['ADMIN'])
			const before = await readTeamSms(operationId)
			const [after] = await db
				.update(operations)
				.set({
					teamSmsNumber: changes.number,
					teamSmsName: changes.name,
					teamSmsEnabled: changes.enabled,
					teammateSmsEnabled: changes.teammatesEnabled,
					updatedAt: new Date(),
				})
				.where(eq(operations.id, operationId))
				.returning(teamSmsColumns)
			const saved = requireRow(after)

			const description = describeTeamSmsChanges(before, saved)
			if (description) {
				logSystemEvent({
					operationId,
					actorId: ctx.session.user.id,
					code: 'OPERATION_SETTINGS_CHANGED',
					description,
					visibility: 'OPERATION',
				})
			}
			return saved
		}),

	...smsDepositProcedures,
	...smsPageProcedures,
})
