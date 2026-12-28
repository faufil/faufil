import { and, assignments, eq, isNull, messages, operationMembers, or, sql } from '@faufil/db'

// The two joins every Message read makes to say who wrote it: `message.list`, `message.threads`
// and the Fichiers tab share them.

// The author's direction (`isDescending`), resolved live off the author's
// *current* Operation Role membership row rather than snapshotted (see
// `messageSchema.isDescending`'s own comment).
export function authorRoleJoin() {
	return and(
		eq(operationMembers.userId, messages.authorId),
		eq(operationMembers.operationId, messages.operationId),
	)
}

// The Moyen the author was crewing when this message was written
// (`written_at`, else arrival `createdAt`), from Assignment history rather than a
// stored column (see `messageSchema.authorAssetId`). Assignment rows never overlap per
// (operationId, userId), so at most one row matches per message.
export function authorAssetJoin() {
	const writtenAt = sql`coalesce(${messages.writtenAt}, ${messages.createdAt})`
	return and(
		eq(assignments.userId, messages.authorId),
		eq(assignments.operationId, messages.operationId),
		sql`${assignments.startedAt} <= ${writtenAt}`,
		or(isNull(assignments.endedAt), sql`${assignments.endedAt} > ${writtenAt}`),
	)
}
