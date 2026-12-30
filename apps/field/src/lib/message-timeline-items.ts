import type { Message, MessageAttachment } from '@faufil/domain'
import { type AuthorLabels, messageAuthorName } from './message-author-label'
import { queuedPlaceFields, resolveQuoteWithPlace } from './message-place'
import type { TimelineMessage, TimelineQueued } from './message-timeline'
import type { MessageSendEntry } from './poi-outbox'
import { genericFailureMessageKey } from './poi-outbox-drain'
import { toQueuedFileView } from './queued-attachment-files'

interface ChannelMessage extends Partial<Pick<Message, 'location' | 'mentions'>> {
	id: string
	text: string
	createdAt: string | Date
	urgent: boolean
	authorId: string | null
	authorName: string | null
	authorNameRemoved?: boolean // the retention sweep removed the author
	authorImage?: string | null // none from an older instance
	authorAssetId?: string | null // the Moyen the author was on when writing
	isDescending: boolean
	targetType: string
	replyToMessageId: string | null
	attachments?: MessageAttachment[] // none from an older instance
	writtenAt?: string | Date | null // none from an older instance
}

export interface SentItemContext {
	selfId: string | undefined
	canReply: boolean
	channelMessages: ReadonlyArray<ChannelMessage>
	organizationPill: string // `resolveMessageTargetLabel` or the generic Organization label
	labels: { self: string; pc: string } & AuthorLabels // `pc` after a name
	assetNames?: ReadonlyMap<string, string> // The Moyens this phone knows
	describeFiles?: (attachments: MessageAttachment[]) => string // A file-only quote
}

export function toSentTimelineItem(
	message: ChannelMessage,
	context: SentItemContext,
): TimelineMessage {
	const isSelf = message.authorId === context.selfId
	const authorName = messageAuthorName(message, context.labels)
	return {
		kind: 'message',
		id: message.id,
		text: message.text,
		createdAt: new Date(message.createdAt),
		urgent: message.urgent,
		senderKind: isSelf ? 'self' : message.isDescending ? 'pc' : 'peer',
		authorName,
		authorKey: message.authorId ?? `deleted:${authorName}`,
		authorImage: message.authorImage ?? null,
		authorContext: authorContext(message, context),
		organizationPill: message.targetType === 'organization' ? context.organizationPill : null,
		canReply: !isSelf && context.canReply,
		quote: resolveQuoteWithPlace(message, context),
		attachments: message.attachments,
		writtenAt: message.writtenAt ? new Date(message.writtenAt) : null,
		...{ location: message.location ?? null, mentions: message.mentions },
	}
}

// « Claire Vernet · Coordinateur », or the name alone without the author's Moyen.
function authorContext(message: ChannelMessage, context: SentItemContext): string | null {
	if (message.isDescending) return context.labels.pc
	if (!message.authorAssetId) return null
	return context.assetNames?.get(message.authorAssetId) ?? null
}

// A send still in the outbox, pending or refused. Its footer: state, then the group's last time.
export function toQueuedTimelineItem(entry: MessageSendEntry): TimelineQueued {
	const reason = entry.failureReason ?? 'field.poiOutbox.failureRefused'
	return {
		kind: 'queued',
		id: entry.id,
		text: entry.text,
		createdAt: new Date(entry.createdAt),
		urgent: false,
		status: entry.status === 'failed' ? 'failed' : 'pending',
		failureMessageKey: entry.status === 'failed' ? genericFailureMessageKey(reason) : null,
		files: entry.attachments?.map(toQueuedFileView),
		...queuedPlaceFields(entry),
	}
}
