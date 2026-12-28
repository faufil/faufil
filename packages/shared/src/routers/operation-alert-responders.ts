import { and, db, eq, inArray, operationAlertResponders, operationMembers, users } from '@faufil/db'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { canBeAlertResponder } from '../alert-responders'
import { requireOperationMembership, requireOperationRole } from '../authorization'
import { logSystemEvent } from '../system-journal'
import { mergeRouters, protectedProcedure, router } from '../trpc'
import { operationRouter } from './operation'

// The Operation's Responsables d'alerte. Spread into `operationRouter`
// (`operation.setAlertResponders`, `operation.listAlertResponders`).
const responderSchema = z.object({ userId: z.string(), name: z.string() })

async function currentResponders(operationId: string) {
	return db
		.select({ userId: operationAlertResponders.userId, name: users.name })
		.from(operationAlertResponders)
		.innerJoin(users, eq(users.id, operationAlertResponders.userId))
		.innerJoin(
			operationMembers,
			and(
				eq(operationMembers.operationId, operationAlertResponders.operationId),
				eq(operationMembers.userId, operationAlertResponders.userId),
			),
		)
		.where(eq(operationAlertResponders.operationId, operationId))
		.orderBy(users.name)
}

export const operationAlertResponderProcedures = {
	// Any member reads the list: the Moi tab tells a crew member who watches over them.
	listAlertResponders: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(responderSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			return currentResponders(input.operationId)
		}),

	// Replaces the whole list. Admin and Éditeur of the Operation only.
	setAlertResponders: protectedProcedure
		.input(
			z.object({
				operationId: z.string().uuid(),
				userIds: z.array(z.string()).max(50),
			}),
		)
		.output(z.array(responderSchema))
		.mutation(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN', 'EDITOR'])
			const userIds = [...new Set(input.userIds)]

			if (userIds.length > 0) {
				const members = await db
					.select({ userId: operationMembers.userId, role: operationMembers.role })
					.from(operationMembers)
					.where(
						and(
							eq(operationMembers.operationId, input.operationId),
							inArray(operationMembers.userId, userIds),
						),
					)
				const roleOf = new Map(members.map((member) => [member.userId, member.role]))
				for (const userId of userIds) {
					if (!canBeAlertResponder(roleOf.get(userId))) {
						throw new TRPCError({
							code: 'BAD_REQUEST',
							message: 'An Alert responder must be an Operation member who is not an Observer',
						})
					}
				}
			}

			const before = new Set((await currentResponders(input.operationId)).map((r) => r.userId))
			await db.transaction(async (tx) => {
				await tx
					.delete(operationAlertResponders)
					.where(eq(operationAlertResponders.operationId, input.operationId))
				if (userIds.length > 0) {
					await tx.insert(operationAlertResponders).values(
						userIds.map((userId) => ({
							operationId: input.operationId,
							userId,
							addedBy: ctx.session.user.id,
						})),
					)
				}
			})

			const after = await currentResponders(input.operationId)
			const unchanged = after.length === before.size && after.every((r) => before.has(r.userId))
			if (!unchanged) {
				await logSystemEvent({
					operationId: input.operationId,
					actorId: ctx.session.user.id,
					code: 'OPERATION_SETTINGS_CHANGED',
					description:
						after.length > 0
							? `Responsables d'alerte : ${after.map((r) => r.name).join(', ')}.`
							: "Responsables d'alerte : aucun (les Admin et Éditeurs sont prévenus).",
					visibility: 'OPERATION',
				})
			}
			return after
		}),
}

// `operation.*` as the API exposes it: the Operation's own procedures plus the Responsables
// d'alerte ones, merged here so neither `operation.ts` nor `router.ts` grows (file-size ratchet).
export const operationWithAlertRespondersRouter = mergeRouters(
	operationRouter,
	router(operationAlertResponderProcedures),
)
