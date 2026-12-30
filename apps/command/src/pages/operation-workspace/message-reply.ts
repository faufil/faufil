import type { TFunction } from 'i18next'

import { messagePreviewText } from './message-attachments'
import { messageAuthorName } from './message-author-name'
import { type ThreadTarget, isFromField, sameThreadTarget } from './messages-panel-helpers'
import { isOwnMessage } from './messages-read-helpers'
import type { MessageRow, ThreadRow } from './messages-row-types'
import { resolveThreadLabel } from './messages-thread-helpers'

// A quoted message as a bubble or the composer shows it: who wrote it, and its text.
export interface QuotePreview {
	id: string
	author: string
	text: string
}

export interface QuoteContext {
	target: ThreadTarget
	currentUserId: string | null | undefined
	assetNameById: Map<string, string>
	messageById: Map<string, MessageRow>
	threads: Array<ThreadRow>
}

// The quote « Répondre » puts above the composer: « Log · Robert » for a
// field message (the Moyen, then the person), the author's name otherwise.
// Given `t`, a quoted Message without text reads « Photo » or its PDF's name.
export function quoteForReply(
	message: MessageRow,
	assetNameById: Map<string, string>,
	t?: TFunction,
): QuotePreview {
	const assetName =
		isFromField(message) && message.authorAssetId ? assetNameById.get(message.authorAssetId) : null
	const person = (t ? messageAuthorName(message, t) : message.authorName) ?? ''
	return {
		id: message.id,
		author: assetName && person ? `${assetName} · ${person}` : assetName || person,
		text: t ? messagePreviewText(message, t) : message.text,
	}
}

// The quote inside a sent bubble: `undefined` when the message quotes nothing,
// `null` when its quote can't be resolved.
export function buildQuotePreview(
	message: MessageRow,
	context: QuoteContext,
	t: TFunction,
): QuotePreview | null | undefined {
	if (!message.replyToMessageId) return undefined
	const quoted = context.messageById.get(message.replyToMessageId)
	if (!quoted) return null
	const isMine = isOwnMessage(quoted.authorId, context.currentUserId)
	const author = isMine ? t('workspace.messages.you') : (messageAuthorName(quoted, t) ?? '')
	// A quote from another thread says which one.
	const elsewhere = !sameThreadTarget(quoted, context.target)
	const threadLabel = resolveThreadLabel(t('workspace.messages.all'), quoted, context.threads)
	return {
		id: quoted.id,
		author: elsewhere && threadLabel ? `${author} · ${threadLabel}` : author,
		text: messagePreviewText(quoted, t),
	}
}

// « Voir sur la carte » only for a message that carries its position and its Moyen.
export function messageMapPoint(
	message: MessageRow,
): { assetId: string; point: { lat: number; lon: number } } | null {
	const { authorAssetId: assetId, lat, lon } = message
	return assetId && lat !== null && lon !== null ? { assetId, point: { lat, lon } } : null
}

export function showMessageOnMap(
	message: MessageRow,
	onShowPointOnMap?: (assetId: string, point: { lat: number; lon: number }) => void,
) {
	const located = messageMapPoint(message)
	if (located) onShowPointOnMap?.(located.assetId, located.point)
}
