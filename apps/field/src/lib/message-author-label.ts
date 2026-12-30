// A Message without author: « Nom retiré » once the retention sweep removed it,
// « Compte supprimé » when the account was deleted.
export interface AuthorLabels {
	deletedAuthor: string
	nameRemoved: string
}

export function messageAuthorName(
	message: { authorName: string | null; authorNameRemoved?: boolean },
	labels: AuthorLabels,
): string {
	if (message.authorName !== null) return message.authorName
	return message.authorNameRemoved ? labels.nameRemoved : labels.deletedAuthor
}
