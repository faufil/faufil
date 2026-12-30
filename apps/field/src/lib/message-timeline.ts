import type { MessageAttachment, MessageLocation, MessageMention } from '@faufil/domain'
import { type DaySeparatorLabel, dayKey, resolveDaySeparatorLabel } from './day-separator'
import { joinsGroup } from './message-group-join'
import type { MessageQuoteView } from './message-quote'
import type { QueuedFileView } from './queued-attachment'

// The pure grouping behind a channel's bubble list: day separators, and consecutive
// messages from the same emitter (the same author id) collapsed into one visual group
// (one avatar/header, one time in the footer). Independent of i18n and React.

export type SenderKind = 'self' | 'pc' | 'peer'

interface TimelineItemBase {
	id: string
	text: string
	createdAt: Date
	urgent: boolean
	location?: MessageLocation | null // Sent or still queued
	mentions?: MessageMention[]
}

export interface TimelineMessage extends TimelineItemBase {
	kind: 'message'
	senderKind: SenderKind
	// 'pc' and 'peer' are both signed with the author's name.
	authorName: string
	authorKey: string // groups bubbles: the author's id, never the name
	authorImage: string | null
	authorContext: string | null // « Coordinateur » for 'pc', the author's Moyen for 'peer'
	// The one audience pill that survives in a tabbed screen, carried
	// pre-resolved (see message-target-label.ts) rather than re-derived here.
	organizationPill: string | null
	canReply: boolean
	quote?: MessageQuoteView | null // The message this one answers
	attachments?: MessageAttachment[] // Its images and PDF
	writtenAt?: Date | null // Null from an older instance
	received?: { channel: 'sms' | 'beacon'; unverified: boolean } // A teammate's record
}

export interface TimelineQueued extends TimelineItemBase {
	kind: 'queued'
	status: 'pending' | 'failed'
	failureMessageKey: string | null // genericFailureMessageKey's output, null while pending
	files?: QueuedFileView[] // The copies waiting on the phone, shown before they leave
}

export type TimelineItem = TimelineMessage | TimelineQueued

export interface MessageGroup {
	type: 'group'
	key: string
	senderKind: SenderKind
	senderKey: string // '' for 'self'
	senderName: string // '' for 'self'
	senderImage: string | null
	senderContext: string | null
	items: TimelineItem[]
}

export interface DaySeparatorItem {
	type: 'day'
	key: string
	label: DaySeparatorLabel
}

export type TimelineRenderItem = DaySeparatorItem | MessageGroup

export type SenderIdentity = Pick<
	MessageGroup,
	'senderKind' | 'senderKey' | 'senderName' | 'senderImage' | 'senderContext'
>

const SELF: SenderIdentity = {
	senderKind: 'self',
	senderKey: '',
	senderName: '',
	senderImage: null,
	senderContext: null,
}

function senderIdentity(item: TimelineItem): SenderIdentity {
	if (item.kind === 'queued' || item.senderKind === 'self') return SELF
	return {
		senderKind: item.senderKind,
		senderKey: item.authorKey,
		senderName: item.authorName,
		senderImage: item.authorImage,
		senderContext: item.authorContext,
	}
}

// `items` must already be in chronological order (oldest first) — same order
// `message.list` returns and the outbox's own queue preserves.
export function buildMessageTimeline(
	items: readonly TimelineItem[],
	now: Date,
): TimelineRenderItem[] {
	const result: TimelineRenderItem[] = []
	let currentDayKey: string | null = null
	let currentGroup: MessageGroup | null = null

	for (const item of items) {
		const key = dayKey(item.createdAt)
		if (key !== currentDayKey) {
			result.push({
				type: 'day',
				key: `day-${key}`,
				label: resolveDaySeparatorLabel(item.createdAt, now),
			})
			currentDayKey = key
			currentGroup = null
		}

		const identity = senderIdentity(item)
		if (currentGroup && joinsGroup(currentGroup, item, identity)) {
			currentGroup.items.push(item)
		} else {
			currentGroup = { type: 'group', key: `group-${item.id}`, ...identity, items: [item] }
			result.push(currentGroup)
		}
	}

	return result
}
