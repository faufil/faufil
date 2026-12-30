import { type AuthorLabels, messageAuthorName } from './message-author-label'

// The message a reply quotes, as its bubble shows it: who wrote it, then its
// text. « Vous » for the caller, the author's name otherwise, a Coordination author
// included (the fixed « Coordinateur » is gone).
export interface MessageQuoteView {
	author: string
	text: string
}

interface QuotableMessage {
	id: string
	text: string
	authorId: string | null
	authorName: string | null
	authorNameRemoved?: boolean
	isDescending: boolean
	replyToMessageId: string | null
}

export function resolveMessageQuote(
	message: QuotableMessage,
	channelMessages: ReadonlyArray<QuotableMessage>,
	selfId: string | undefined,
	labels: { self: string; pc: string } & AuthorLabels,
): MessageQuoteView | null {
	if (!message.replyToMessageId) return null
	const quoted = channelMessages.find((candidate) => candidate.id === message.replyToMessageId)
	if (!quoted) return null
	const author =
		quoted.authorId !== null && quoted.authorId === selfId
			? labels.self
			: messageAuthorName(quoted, labels)
	return { author, text: quoted.text }
}
