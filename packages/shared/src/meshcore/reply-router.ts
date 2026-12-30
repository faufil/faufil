// The radio replies seen from a phone with a beacon, and from the author of a message.
import { and, db, eq, isNull, meshcoreReplies, messages, users } from '@faufil/db'
import { base64UrlDecode } from '@faufil/domain'
import { decodeReplyItem, verifyReplyItem } from '@faufil/meshcore'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationEditScope, requireOperationMembership } from '../authorization'
import { createRateLimiter, rateLimitByUser } from '../rate-limit'
import { emitMeshcoreRepliesChanged } from '../realtime-events'
import { smsRecordKey } from '../sms-record-key'
import { protectedProcedure } from '../trpc'
import { lastInternetContacts } from './radio-reach'
import { openReplies } from './replies'

// As the deposit of records: far above a real relay, and slow for whoever tries keys.
const ackLimiter = createRateLimiter({ windowMs: 60_000, max: 10 })

const ackResultSchema = z.enum(['acknowledged', 'unknown', 'badSignature', 'corrupt'])
type AckResult = z.infer<typeof ackResultSchema>

async function acknowledge(operationId: string, encoded: string): Promise<AckResult> {
	const bytes = base64UrlDecode(encoded)
	const item = bytes && decodeReplyItem(bytes)
	if (!item || item.type !== 'ack') return 'corrupt'
	const [reply] = await db
		.select({ id: meshcoreReplies.id, recipientUserId: meshcoreReplies.recipientUserId })
		.from(meshcoreReplies)
		.where(
			and(eq(meshcoreReplies.operationId, operationId), eq(meshcoreReplies.number, item.number)),
		)
	if (!reply) return 'unknown'
	const key = smsRecordKey(operationId, reply.recipientUserId)
	if (!verifyReplyItem(item, operationId, reply.recipientUserId, key)) return 'badSignature'
	await db
		.update(meshcoreReplies)
		.set({ acknowledgedAt: new Date() })
		.where(and(eq(meshcoreReplies.id, reply.id), isNull(meshcoreReplies.acknowledgedAt)))
	return 'acknowledged'
}

export const meshcoreReplyProcedures = {
	// What a phone with a beacon sends for teammates without internet, as base64url items. A
	// reply leaves the list once its recipient reached the server by internet after it.
	pendingReplies: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(z.string()))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			const open = await openReplies(input.operationId)
			const oldest = open[0]?.createdAt
			if (!oldest) return []
			const recipients = [...new Set(open.map((reply) => reply.recipientUserId))]
			const online = await lastInternetContacts(input.operationId, recipients, oldest)
			return open
				.filter(
					(reply) => (online.get(reply.recipientUserId) ?? reply.createdAt) <= reply.createdAt,
				)
				.map((reply) => reply.bytes)
		}),

	// The recipients' signed acknowledgements, from their own phone or heard by radio.
	acknowledgeReplies: protectedProcedure
		.use(rateLimitByUser(ackLimiter))
		.input(
			z.object({
				operationId: z.string().uuid(),
				acks: z
					.array(
						z
							.string()
							.regex(/^[A-Za-z0-9_-]+$/)
							.max(40),
					)
					.min(1)
					.max(30),
			}),
		)
		.output(z.array(ackResultSchema))
		.mutation(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			const results: AckResult[] = []
			for (const ack of input.acks) results.push(await acknowledge(input.operationId, ack))
			if (results.includes('acknowledged')) emitMeshcoreRepliesChanged(input.operationId)
			return results
		}),

	// « Remis » by radio, person by person: only after her acknowledgement.
	messageDeliveries: protectedProcedure
		.input(z.object({ messageId: z.string().uuid() }))
		.output(
			z.array(
				z.object({ userId: z.string(), userName: z.string(), deliveredAt: z.date().nullable() }),
			),
		)
		.query(async ({ ctx, input }) => {
			const [message] = await db.select().from(messages).where(eq(messages.id, input.messageId))
			if (!message) throw new TRPCError({ code: 'NOT_FOUND' })
			if (message.authorId !== ctx.session.user.id) {
				await requireOperationEditScope(
					ctx.session,
					message.operationId,
					message.authorOrganizationId,
				)
			}
			const rows = await db
				.select({
					userId: meshcoreReplies.recipientUserId,
					userName: users.name,
					deliveredAt: meshcoreReplies.acknowledgedAt,
				})
				.from(meshcoreReplies)
				.innerJoin(users, eq(users.id, meshcoreReplies.recipientUserId))
				.where(eq(meshcoreReplies.messageId, input.messageId))
				.orderBy(users.name)
			return rows
		}),
}
