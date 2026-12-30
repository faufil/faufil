import type { TFunction } from 'i18next'

import type { MessageRow } from './messages-row-types'

// « Nom retiré » once the retention sweep removed the author; empty for a deleted
// account, whose Moyen alone is shown.
export function messageAuthorName(
	message: Pick<MessageRow, 'authorName' | 'authorNameRemoved'>,
	t: TFunction,
): string | null {
	if (message.authorName !== null) return message.authorName
	return message.authorNameRemoved ? t('workspace.messages.nameRemoved') : null
}
