import { assignments, db, desc, eq, messages, operationMembers, users } from '@faufil/db'

import { withAuthorImage } from '../profile-image'
import { messageAuthorColumns, withDescending } from './message-author-columns'
import { authorAssetJoin, authorRoleJoin } from './message-author-joins'
import { threadKey } from './message-unread'

export { withDescending }

// Every Message read joins `users`, `authorAssetJoin()` and `authorRoleJoin()` for these.
export const messageRowColumns = {
	id: messages.id,
	operationId: messages.operationId,
	targetType: messages.targetType,
	targetOrganizationId: messages.targetOrganizationId,
	targetTeamId: messages.targetTeamId,
	targetAssetId: messages.targetAssetId,
	authorId: messages.authorId,
	authorOrganizationId: messages.authorOrganizationId,
	urgent: messages.urgent,
	replyToMessageId: messages.replyToMessageId,
	text: messages.text,
	lat: messages.lat,
	lon: messages.lon,
	capturedAt: messages.capturedAt,
	createdAt: messages.createdAt,
	writtenAt: messages.writtenAt,
	location: messages.location,
	mentions: messages.mentions,
	relayedRecordId: messages.relayedRecordId, // Read as `origin` by `withAttachments`
	...messageAuthorColumns,
	authorImage: users.image, // Served through `withAuthorImage`, never raw
}

// The last Message of every fil in one query (`DISTINCT ON` the target), by `threadKey`.
export async function lastMessageByThread(operationId: string, hideNames: boolean) {
	const target = [
		messages.targetType,
		messages.targetOrganizationId,
		messages.targetTeamId,
		messages.targetAssetId,
	]
	const rows = await db
		.selectDistinctOn(target, messageRowColumns)
		.from(messages)
		.leftJoin(users, eq(users.id, messages.authorId))
		.leftJoin(assignments, authorAssetJoin())
		.leftJoin(operationMembers, authorRoleJoin())
		.where(eq(messages.operationId, operationId))
		.orderBy(...target, desc(messages.createdAt), desc(messages.id))
	return new Map(
		rows.map((row) => [threadKey(row), withDescending(withAuthorImage(row, hideNames))]),
	)
}
