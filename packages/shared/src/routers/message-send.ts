import { db, eq, messages, operations } from '@faufil/db'
import type {
	MessageAudienceReader,
	MessageAudienceTarget,
	OperationRole,
	createMessageInputSchema,
} from '@faufil/domain'
import { canReadMessage } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import type { z } from 'zod'

import { isAssetPaused } from '../position-report'

type SendInput = z.infer<typeof createMessageInputSchema>

// "Répondre" is a plain context quote, it decides nothing about
// the audience. A `replyToMessageId` must still reference a message the author
// can actually read, or the quoted text would leak into a fil they can't see.
export async function assertReplyReadable(
	input: SendInput,
	reader: MessageAudienceReader,
	resolveTarget: (row: typeof messages.$inferSelect) => Promise<MessageAudienceTarget>,
): Promise<void> {
	if (!input.replyToMessageId) return
	const [replyTo] = await db.select().from(messages).where(eq(messages.id, input.replyToMessageId))
	if (!replyTo || replyTo.operationId !== input.operationId) {
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: 'replyToMessageId does not reference a message in this Operation',
		})
	}
	if (!canReadMessage(await resolveTarget(replyTo), reader)) {
		throw new TRPCError({
			code: 'FORBIDDEN',
			message: 'Cannot quote a message outside your own audience',
		})
	}
}

// `fieldRepliesEnabled` gates the field's write door
// specifically; an Admin/Éditeur is never gated by it.
export async function assertFieldRepliesEnabled(
	role: OperationRole,
	operationId: string,
): Promise<void> {
	if (role !== 'MEMBER' && role !== 'ACTEUR') return
	const [operation] = await db.select().from(operations).where(eq(operations.id, operationId))
	if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
	if (!operation.fieldRepliesEnabled) {
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: 'Field replies are disabled for this Operation',
		})
	}
}

// The Pause guard as a domain rule: a message written by a Moyen
// currently `unavailable` carries no position, whatever the client sent. The
// client can be a step behind the Pause (the local cut is best effort), so
// this is the actual guarantee. A PC message never carries a position.
export async function resolveSendPosition(
	input: SendInput,
	assetId: string | null,
): Promise<{ lat: number | null; lon: number | null; capturedAt: Date | null }> {
	const none = { lat: null, lon: null, capturedAt: null }
	if (input.lat === undefined || input.lon === undefined || input.capturedAt === undefined) {
		return none
	}
	if (assetId !== null && (await isAssetPaused(assetId))) return none
	return { lat: input.lat, lon: input.lon, capturedAt: input.capturedAt }
}
