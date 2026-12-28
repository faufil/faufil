import { type SQL, and, count, db, messageReads, messages, operationMembers } from '@faufil/db'
import { generateId } from '@faufil/domain'
import {
	type UnreadScope,
	unreadAscendingConditions,
	unreadJoins,
} from './message-unread-conditions'

export function threadKey(target: {
	targetType: string
	targetOrganizationId: string | null
	targetTeamId: string | null
	targetAssetId: string | null
}): string {
	return [
		target.targetType,
		target.targetOrganizationId ?? '',
		target.targetTeamId ?? '',
		target.targetAssetId ?? '',
	].join('|')
}

// ONE aggregated query for the whole Operation, keyed by `threadKey` (no unread: absent).
export async function unreadCountsByThread(
	userId: string,
	operationId: string,
	scope: UnreadScope = 'field',
): Promise<Map<string, number>> {
	const joins = unreadJoins(userId)
	const rows = await db
		.select({
			targetType: messages.targetType,
			targetOrganizationId: messages.targetOrganizationId,
			targetTeamId: messages.targetTeamId,
			targetAssetId: messages.targetAssetId,
			unread: count(),
		})
		.from(messages)
		.leftJoin(messageReads, joins.readJoin)
		.leftJoin(operationMembers, joins.authorRoleJoin)
		.where(and(...unreadAscendingConditions(userId, operationId, scope)))
		.groupBy(
			messages.targetType,
			messages.targetOrganizationId,
			messages.targetTeamId,
			messages.targetAssetId,
		)
	return new Map(rows.map((row) => [threadKey(row), Number(row.unread)]))
}

// Marks, for `userId` only, every unread ascending message of one fil (pinned by
// `threadConditions`) read in one call. True when at least one read was recorded.
export async function markThreadRead(
	userId: string,
	operationId: string,
	threadConditions: SQL[],
): Promise<boolean> {
	const joins = unreadJoins(userId)
	const unread = await db
		.select({ id: messages.id })
		.from(messages)
		.leftJoin(messageReads, joins.readJoin)
		.leftJoin(operationMembers, joins.authorRoleJoin)
		.where(and(...unreadAscendingConditions(userId, operationId), ...threadConditions))
	if (unread.length === 0) return false
	const inserted = await db
		.insert(messageReads)
		.values(unread.map((row) => ({ id: generateId(), messageId: row.id, userId })))
		.onConflictDoNothing()
		.returning({ id: messageReads.id })
	return inserted.length > 0
}
