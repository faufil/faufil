import {
	type SQL,
	and,
	eq,
	inArray,
	isNull,
	messageReads,
	messages,
	ne,
	not,
	operationMembers,
	or,
} from '@faufil/db'

// "unread" means: an ASCENDING message (written from the field, i.e.
// its author is not an ADMIN/EDITOR of the Operation, same definition as
// `isPcRole` in @faufil/domain) that the caller has not marked read. Messages
// written from the PC (by the caller or by another operator) never count.
// The caller's own messages are excluded as well (a sender isn't shown their
// own message as unread).
//
// That rule is the App PC's. The App Terrain counts every message the
// caller can read, unread and not written by them, whatever its author's role
// (an Éditeur can be in the field too): scope 'field'.
export type UnreadScope = 'field' | 'ascending'

export function unreadAscendingConditions(
	userId: string,
	operationId: string,
	scope: UnreadScope = 'ascending',
): SQL[] {
	const conditions = [
		eq(messages.operationId, operationId),
		isNull(messageReads.id),
		// The sweep deletes the read receipts: a Message it went through is never unread.
		isNull(messages.authorWasDescending),
		or(isNull(messages.authorId), ne(messages.authorId, userId)),
		scope === 'ascending'
			? or(isNull(operationMembers.role), not(inArray(operationMembers.role, ['ADMIN', 'EDITOR'])))
			: undefined,
	]
	return conditions.filter((condition): condition is SQL => condition !== undefined)
}

export function unreadJoins(userId: string) {
	return {
		readJoin: and(eq(messageReads.messageId, messages.id), eq(messageReads.userId, userId)),
		authorRoleJoin: and(
			eq(operationMembers.userId, messages.authorId),
			eq(operationMembers.operationId, messages.operationId),
		),
	}
}
