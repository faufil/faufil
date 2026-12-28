// The transcript's own grouping: day separators, and consecutive
// messages from the same author folded under one header/avatar. Generic over the
// message shape so it's testable without the full wire row.

export interface TranscriptDayDivider {
	kind: 'day'
	key: string
	label: string
}

// "Nouveaux messages", above the first message unread when the fil opened.
export interface TranscriptNewDivider {
	kind: 'new'
	key: 'new'
}

export interface TranscriptMessageGroup<TMessage> {
	kind: 'group'
	// A deleted author's `authorId` is null: `null` is its own stable key.
	authorKey: string
	fromField: boolean
	messages: Array<TMessage>
}

export type TranscriptItem<TMessage> =
	| TranscriptDayDivider
	| TranscriptNewDivider
	| TranscriptMessageGroup<TMessage>

interface GroupableMessage {
	id: string
	authorId: string | null
	isDescending: boolean
	createdAt: Date | string
}

// Local calendar day, not UTC — two messages either side of midnight in the
// operator's own timezone should land in different day dividers regardless of
// what the underlying UTC instant looks like.
function dayKey(date: Date): string {
	const year = date.getFullYear()
	const month = String(date.getMonth() + 1).padStart(2, '0')
	const day = String(date.getDate()).padStart(2, '0')
	return `${year}-${month}-${day}`
}

export function groupMessagesForTranscript<TMessage extends GroupableMessage>(
	messages: Array<TMessage>,
	formatDayLabel: (date: Date, key: string) => string,
	firstUnreadId: string | null = null,
): Array<TranscriptItem<TMessage>> {
	const items: Array<TranscriptItem<TMessage>> = []
	let currentDayKey: string | null = null
	let currentGroup: TranscriptMessageGroup<TMessage> | null = null

	for (const message of messages) {
		const createdAt = new Date(message.createdAt)
		const key = dayKey(createdAt)
		const authorKey = message.authorId ?? '__unknown__'

		if (key !== currentDayKey) {
			currentDayKey = key
			currentGroup = null // a day boundary always breaks a group
			items.push({ kind: 'day', key, label: formatDayLabel(createdAt, key) })
		}
		if (message.id === firstUnreadId) {
			currentGroup = null
			items.push({ kind: 'new', key: 'new' })
		}

		if (currentGroup && currentGroup.authorKey === authorKey) {
			currentGroup.messages.push(message)
		} else {
			currentGroup = {
				kind: 'group',
				authorKey,
				fromField: !message.isDescending,
				messages: [message],
			}
			items.push(currentGroup)
		}
	}

	return items
}

// The group's header as two pieces: the author's name ("Vous" for the
// caller) and, for a field group, the Moyen written from. `assetName` is `null`
// when it would just repeat `name` (a Moyen named after its sole crew member).
export interface GroupHeaderLabel {
	name: string
	assetName: string | null
}

export function resolveGroupHeaderLabel(
	first: {
		isPending: boolean
		authorId: string | null
		authorName: string | null
		authorAssetId: string | null
		fromField: boolean
	},
	currentUserId: string | null | undefined,
	assetNameById: Map<string, string>,
	youLabel: string,
): GroupHeaderLabel {
	if (first.isPending) return { name: youLabel, assetName: null }
	const isMine = first.authorId !== null && first.authorId === currentUserId
	const name = isMine ? youLabel : (first.authorName ?? '')
	if (first.fromField && first.authorAssetId) {
		const assetName = assetNameById.get(first.authorAssetId)
		if (assetName && assetName.trim().toLowerCase() !== name.trim().toLowerCase()) {
			return { name, assetName }
		}
	}
	return { name, assetName: null }
}
