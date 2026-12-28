// What `/v1` checks before it closes, deletes or reads a training
// Operation, or makes one of its Personnages act. The gestures themselves go through the
// usual procedures, called with the Personnage's account.
import { db, desc, eq, messages } from '@faufil/db'
import { operationStatusSchema } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import {
	calledByApplicationProcedure,
	requireOwnTrainingOperation,
	requireTrainingCharacter,
} from '../training-operation-access'

const operationIdInput = z.object({ operationId: z.string().uuid() })
// What `state` shows of the Messages: the last ones, newest first. One query, for a
// call repeated every 5 seconds; the person is the Operation's Admin and reads every thread.
const STATE_MESSAGES_MAX = 100

const characterInput = operationIdInput.extend({ userId: z.string().min(1) })

export const trainingPlayProcedures = {
	// The training Operation the Application created for this person, else 404.
	requireOwn: calledByApplicationProcedure
		.input(operationIdInput)
		.output(z.object({ status: operationStatusSchema }))
		.query(async ({ ctx, input }) => {
			const { status } = await requireOwnTrainingOperation(
				db,
				input.operationId,
				ctx.session.user.id,
				ctx.application.clientId,
			)
			return { status }
		}),

	// A Personnage of that Operation may act while it is open. Never a real User.
	requireCharacter: calledByApplicationProcedure
		.input(characterInput)
		.output(z.void())
		.query(async ({ ctx, input }) => {
			const operation = await requireOwnTrainingOperation(
				db,
				input.operationId,
				ctx.session.user.id,
				ctx.application.clientId,
			)
			await requireTrainingCharacter(input.operationId, input.userId)
			if (operation.status === 'CLOSED') {
				throw new TRPCError({ code: 'CONFLICT', message: 'The Operation is closed.' })
			}
		}),

	messages: calledByApplicationProcedure
		.input(operationIdInput)
		.output(
			z.array(
				z.object({
					id: z.string(),
					authorId: z.string().nullable(),
					targetType: z.string(),
					targetTeamId: z.string().nullable(),
					targetAssetId: z.string().nullable(),
					text: z.string(),
					urgent: z.boolean(),
					createdAt: z.date(),
				}),
			),
		)
		.query(async ({ ctx, input }) => {
			await requireOwnTrainingOperation(
				db,
				input.operationId,
				ctx.session.user.id,
				ctx.application.clientId,
			)
			return db
				.select({
					id: messages.id,
					authorId: messages.authorId,
					targetType: messages.targetType,
					targetTeamId: messages.targetTeamId,
					targetAssetId: messages.targetAssetId,
					text: messages.text,
					urgent: messages.urgent,
					createdAt: messages.createdAt,
				})
				.from(messages)
				.where(eq(messages.operationId, input.operationId))
				.orderBy(desc(messages.createdAt))
				.limit(STATE_MESSAGES_MAX)
		}),
}
