import { db, eq, operations } from '@faufil/db'
import { type MessageReplyTarget, type MessageTargetType, canWriteMessage } from '@faufil/domain'

import { resolveMessageIdentityOrNull } from '../routers/message-identity'
import { resolveTargetFromRow } from '../routers/message-thread-access'

interface MessageRow {
	id: string
	operationId: string
	targetType: MessageTargetType
	targetOrganizationId: string | null
	targetTeamId: string | null
	targetAssetId: string | null
}

// The fil a « Répondre » from the notification would write into: the Message's own, with the
// rules `message.send` applies (the write table, replies from the field allowed). Null otherwise,
// so the phone shows no button it could not honour.
export async function replyTargetFor(
	message: MessageRow,
	userId: string,
): Promise<MessageReplyTarget | null> {
	const identity = await resolveMessageIdentityOrNull(userId, message.operationId)
	if (!identity) return null
	if (!canWriteMessage(await resolveTargetFromRow(message), identity)) return null
	if (identity.role === 'MEMBER' || identity.role === 'ACTEUR') {
		const [operation] = await db
			.select({ fieldRepliesEnabled: operations.fieldRepliesEnabled })
			.from(operations)
			.where(eq(operations.id, message.operationId))
		if (!operation?.fieldRepliesEnabled) return null
	}
	return {
		messageId: message.id,
		targetType: message.targetType,
		targetOrganizationId: message.targetOrganizationId,
		targetTeamId: message.targetTeamId,
		targetAssetId: message.targetAssetId,
	}
}
