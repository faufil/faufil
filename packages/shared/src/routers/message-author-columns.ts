import { assignments, messages, operationMembers, sql, users } from '@faufil/db'
import { type OperationRole, isPcRole } from '@faufil/domain'

// The author's Moyen from `authorAssetJoin()`, or the one the retention sweep copied once the
// author's Affectation lost its person.
export const authorAssetId = sql<
	string | null
>`coalesce(${assignments.assetId}, ${messages.authorAssetId})`

// Who wrote a Message, for every read that joins `users`, `authorAssetJoin()` and
// `authorRoleJoin()`.
export const messageAuthorColumns = {
	authorName: users.name,
	authorAssetId,
	authorRole: operationMembers.role,
	authorWasDescending: messages.authorWasDescending,
}

// Every row a reader sees carries its direction, from `authorRoleJoin()`. Once the retention
// sweep emptied the author, the direction it copied (`authorWasDescending`) is read.
export function withDescending<
	T extends {
		authorId: string | null
		authorRole: OperationRole | null
		authorWasDescending: boolean | null
	},
>(
	row: T,
): Omit<T, 'authorRole' | 'authorWasDescending'> & {
	isDescending: boolean
	authorNameRemoved: boolean
} {
	const { authorRole, authorWasDescending, ...rest } = row
	return {
		...rest,
		isDescending: authorWasDescending ?? isPcRole(authorRole),
		authorNameRemoved: authorWasDescending !== null && row.authorId === null,
	}
}
