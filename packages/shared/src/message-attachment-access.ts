import { db, eq, messageAttachments, messages } from '@faufil/db'
import {
	type MessageAudienceTarget,
	type MessageTargetType,
	canReadMessage,
	canWriteMessage,
} from '@faufil/domain'

import {
	resolveAndValidateTarget,
	resolveMessageIdentityOrNull,
	resolveTargetFromRow,
	toReader,
} from './routers/message'
import { isPublicLinkServiceUser } from './routers/message-attachment-rows'

export { toMessageAttachment } from './routers/message-attachment-rows'
import { assertFieldRepliesEnabled } from './routers/message-send'

// "Message attachments" — who may upload into a fil and who may open a file, for the
// HTTP routes of apps/api. Same rules as `message.send` and `message.list`, applied per request.

export type MessageAttachmentRow = typeof messageAttachments.$inferSelect

export interface AttachmentUploadTarget {
	operationId: string
	targetType: MessageTargetType
	targetOrganizationId?: string
	targetTeamId?: string
	targetAssetId?: string
}

// The validated fil when `userId` may write into it, `null` otherwise (whatever the reason:
// not a member, target outside the Operation, write table, field replies switched off).
export async function authorizeAttachmentUpload(
	userId: string,
	input: AttachmentUploadTarget,
): Promise<MessageAudienceTarget | null> {
	const identity = await resolveMessageIdentityOrNull(userId, input.operationId)
	if (!identity) return null
	try {
		const target = await resolveAndValidateTarget(input.operationId, input)
		if (!canWriteMessage(target, identity)) return null
		await assertFieldRepliesEnabled(identity.role, input.operationId)
		return target
	} catch {
		return null
	}
}

export async function findMessageAttachment(id: string): Promise<MessageAttachmentRow | null> {
	const [row] = await db.select().from(messageAttachments).where(eq(messageAttachments.id, id))
	return row ?? null
}

// `false` when the id was already taken in the meantime.
// `executor`: the transaction of a storage reservation, so the row counts at once.
export async function insertMessageAttachment(
	row: MessageAttachmentRow,
	executor: Pick<typeof db, 'insert'> = db,
): Promise<boolean> {
	const inserted = await executor
		.insert(messageAttachments)
		.values(row)
		.onConflictDoNothing({ target: messageAttachments.id })
		.returning({ id: messageAttachments.id })
	return inserted.length > 0
}

// Exactly the audience of the Message, checked on every request. Not yet sent:
// its uploader only. Removed, or asked by the public-link visitor: nobody.
export async function canOpenMessageAttachment(
	userId: string,
	row: MessageAttachmentRow,
): Promise<boolean> {
	if (row.removedAt !== null) return false
	if (await isPublicLinkServiceUser(userId)) return false
	if (row.messageId === null) return row.uploaderId === userId

	const [message] = await db.select().from(messages).where(eq(messages.id, row.messageId))
	if (!message) return false
	const identity = await resolveMessageIdentityOrNull(userId, message.operationId)
	if (!identity) return false
	return canReadMessage(await resolveTargetFromRow(message), toReader(identity))
}
