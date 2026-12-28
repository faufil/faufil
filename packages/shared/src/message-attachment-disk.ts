import { and, db, inArray, isNull, lt, messageAttachments } from '@faufil/db'

// "Removal": what the api's hourly disk cleanup asks the database. The row is the
// truth; a file goes once its row is gone (Operation, Organization or fil deleted: cascade) or
// removed (Admin, retention sweep).

// "Upload first, send after": an upload never joined to a Message is dropped after this.
export const UNSENT_ATTACHMENT_TTL_MS = 24 * 60 * 60 * 1000

export async function dropUnsentAttachments(now: Date): Promise<void> {
	await db
		.delete(messageAttachments)
		.where(
			and(
				isNull(messageAttachments.messageId),
				lt(messageAttachments.createdAt, new Date(now.getTime() - UNSENT_ATTACHMENT_TTL_MS)),
			),
		)
}

// The ids among `ids` whose files must stay on disk.
export async function attachmentIdsToKeep(ids: readonly string[]): Promise<Set<string>> {
	if (ids.length === 0) return new Set()
	const rows = await db
		.select({ id: messageAttachments.id })
		.from(messageAttachments)
		.where(and(inArray(messageAttachments.id, [...ids]), isNull(messageAttachments.removedAt)))
	return new Set(rows.map((row) => row.id))
}
