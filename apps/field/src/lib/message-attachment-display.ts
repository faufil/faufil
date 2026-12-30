import { type MessageAttachment, isImageAttachmentType } from '@faufil/domain'

import type { AuthorLabels } from './message-author-label'
import { type MessageQuoteView, resolveMessageQuote } from './message-quote'

// How a received Message's files show in its bubble, its notification and a
// quote. Pure: no React, no native module, the caller passes `t`.

type Translate = (key: string, options?: Record<string, unknown>) => string

// Four tiles at most; the fourth carries « +N » for the photos it hides.
export const IMAGE_GRID_MAX_TILES = 4

export interface AttachmentParts {
	images: MessageAttachment[]
	documents: MessageAttachment[]
	removed: MessageAttachment[]
}

export function splitAttachments(attachments: readonly MessageAttachment[]): AttachmentParts {
	const parts: AttachmentParts = { images: [], documents: [], removed: [] }
	for (const attachment of attachments) {
		if (attachment.removed) parts.removed.push(attachment)
		else if (isImageAttachmentType(attachment.mimeType)) parts.images.push(attachment)
		else parts.documents.push(attachment)
	}
	return parts
}

export interface ImageGrid {
	tiles: MessageAttachment[]
	// Photos not shown, drawn as « +N » over the last tile. 0 when they all fit.
	hiddenCount: number
}

export function imageGrid(images: readonly MessageAttachment[]): ImageGrid {
	const tiles = images.slice(0, IMAGE_GRID_MAX_TILES)
	return { tiles, hiddenCount: images.length - tiles.length }
}

// « Image retirée » or « Document retiré »: the name is gone with the file.
export function removedLabelKey(attachment: MessageAttachment): string {
	return isImageAttachmentType(attachment.mimeType)
		? 'field.messages.attachment.imageRemoved'
		: 'field.messages.attachment.documentRemoved'
}

// What stands for a Message without text: « Photo », « 3 photos » or « Document ».
export function attachmentSummary(
	attachments: readonly Pick<MessageAttachment, 'mimeType'>[],
	t: Translate,
): string {
	if (attachments.length === 0) return ''
	const images = attachments.filter((attachment) => isImageAttachmentType(attachment.mimeType))
	if (images.length === 0) return t('field.messages.attachment.document')
	return t('field.messages.attachment.photos', { count: images.length })
}

// The text a notification or a quote shows: the Message's own, else its files.
export function messagePreviewText(
	message: { text: string; attachments?: readonly Pick<MessageAttachment, 'mimeType'>[] },
	t: Translate,
): string {
	return message.text || attachmentSummary(message.attachments ?? [], t)
}

type QuotableWithFiles = Parameters<typeof resolveMessageQuote>[0] & {
	attachments?: MessageAttachment[]
}

// The quote, where a quoted Message without text reads « Photo » rather than nothing.
export function resolveQuoteWithFiles(
	message: QuotableWithFiles,
	context: {
		channelMessages: ReadonlyArray<QuotableWithFiles>
		selfId: string | undefined
		labels: { self: string; pc: string } & AuthorLabels
		describeFiles?: (attachments: MessageAttachment[]) => string
	},
): MessageQuoteView | null {
	const { channelMessages, selfId, labels, describeFiles } = context
	const quote = resolveMessageQuote(message, channelMessages, selfId, labels)
	if (!quote || quote.text || !describeFiles) return quote
	const quoted = channelMessages.find((other) => other.id === message.replyToMessageId)
	return quoted ? { ...quote, text: describeFiles(quoted.attachments ?? []) } : quote
}

// « 1,2 Mo », « 340 Ko »: what the PDF row says next to the name.
export function formatFileSize(bytes: number, language: string): string {
	const units = language.startsWith('fr') ? ['o', 'Ko', 'Mo'] : ['B', 'KB', 'MB']
	let value = bytes
	let unit = 0
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024
		unit += 1
	}
	const digits = unit === 0 || value >= 10 ? 0 : 1
	const number = new Intl.NumberFormat(language, { maximumFractionDigits: digits }).format(value)
	return `${number} ${units[unit]}`
}
