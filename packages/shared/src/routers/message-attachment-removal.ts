import { and, db, eq, inArray, isNull, messageAttachments } from '@faufil/db'
import { isImageAttachmentType } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationRole } from '../authorization'
import { realtimeEventBus } from '../realtime-events'
import { logSystemEvent } from '../system-journal'
import { protectedProcedure } from '../trpc'

// Removing a message attachment ("Retrait"). A removal only marks the row and clears
// the name: the read route refuses the file at once, and the api process deletes it from disk on
// its next hourly pass (apps/api/src/message-attachment-cleanup.ts). No way back.

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

const notRemovedYet = isNull(messageAttachments.removedAt)
const removal = (at: Date) => ({ removedAt: at, name: null })

// The retention sweep (history-retention.ts): every file of the Operation, in the transaction
// that anonymizes its History.
export async function removeOperationAttachments(
	tx: Transaction,
	operationId: string,
	at: Date,
): Promise<void> {
	await tx
		.update(messageAttachments)
		.set(removal(at))
		.where(and(eq(messageAttachments.operationId, operationId), notRemovedYet))
}

// The files of the given Messages only (an Organization deleted from a shared
// Operation): same removal, the disk follows within the hour.
export async function removeMessageAttachments(
	tx: Transaction,
	messageIds: string[],
	at: Date,
): Promise<void> {
	if (messageIds.length === 0) return
	await tx
		.update(messageAttachments)
		.set(removal(at))
		.where(and(inArray(messageAttachments.messageId, messageIds), notRemovedYet))
}

// The Admin of the Operation only. Only a file joined to a Message: an upload never sent is
// its uploader's alone, and goes after 24 hours anyway. A second call does nothing more.
export const removeAttachment = protectedProcedure
	.input(z.object({ attachmentId: z.string().uuid() }))
	.output(z.void())
	.mutation(async ({ ctx, input }) => {
		const [file] = await db
			.select()
			.from(messageAttachments)
			.where(eq(messageAttachments.id, input.attachmentId))
		if (!file?.messageId) throw new TRPCError({ code: 'NOT_FOUND' })
		await requireOperationRole(ctx.session, file.operationId, ['ADMIN'])

		const removed = await db
			.update(messageAttachments)
			.set(removal(new Date()))
			.where(and(eq(messageAttachments.id, file.id), notRemovedYet))
			.returning({ id: messageAttachments.id })
		if (removed.length === 0) return

		realtimeEventBus.emit('event', {
			type: 'message.attachmentRemoved',
			operationId: file.operationId,
			messageId: file.messageId,
			attachmentId: file.id,
		})
		// The Journal is immutable: the name would outlive the file.
		await logSystemEvent({
			operationId: file.operationId,
			actorId: ctx.session.user.id,
			code: 'MESSAGE_ATTACHMENT_REMOVED',
			description: isImageAttachmentType(file.mimeType) ? 'Image retirée' : 'Document retiré',
			visibility: 'OPERATION',
			targetType: 'message',
			targetId: file.messageId,
		})
	})
