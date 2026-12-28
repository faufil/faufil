import {
	MAX_MESSAGE_ATTACHMENTS,
	MAX_MESSAGE_ATTACHMENT_BYTES,
	type MessageAttachment,
	generateId,
	isAcceptedAttachmentType,
	isImageAttachmentType,
} from '@faufil/domain'
import type { TFunction } from 'i18next'

import { type LocationPreviewSource, locationOnlyPreview } from './message-location-view'

// The App PC side of a Message's files: what the composer accepts
// and how a bubble, a quote or the thread list names them. Pure, no React.

// A file waiting in the composer. `id` is the attachment's own, chosen here so a retried
// upload is the same file on the server rather than a second one.
export interface DraftFile {
	id: string
	file: File
}

export type RefusalReason = 'type' | 'size' | 'count' | 'storage' // storage: trial full

export type RefusedFile = { id: string; name: string; reason: RefusalReason }

export function refusalReason(file: File): RefusalReason | null {
	if (!isAcceptedAttachmentType(file.type)) return 'type'
	if (file.size > MAX_MESSAGE_ATTACHMENT_BYTES) return 'size'
	return null
}

// The paperclip, a drop and a paste all land here: accepted files join the draft up to
// ten, every other one gets its own refusal line and the rest stay.
export function addDraftFiles(
	current: { files: DraftFile[]; refused: RefusedFile[] },
	incoming: File[],
): { files: DraftFile[]; refused: RefusedFile[] } {
	const files = [...current.files]
	const refused = [...current.refused]
	for (const file of incoming) {
		const reason = refusalReason(file) ?? (files.length >= MAX_MESSAGE_ATTACHMENTS ? 'count' : null)
		if (reason) refused.push({ id: generateId(), name: file.name, reason })
		else files.push({ id: generateId(), file })
	}
	return { files, refused }
}

export const IMAGE_GRID_MAX_TILES = 4

// Four tiles at most; the last one carries « +N » for the photos it hides.
export function imageGrid<T>(images: readonly T[]): { tiles: T[]; hiddenCount: number } {
	const tiles = images.slice(0, IMAGE_GRID_MAX_TILES)
	return { tiles, hiddenCount: images.length - tiles.length }
}

export function splitAttachments(attachments: readonly MessageAttachment[]) {
	const images = attachments.filter((a) => !a.removed && isImageAttachmentType(a.mimeType))
	const documents = attachments.filter((a) => !a.removed && !isImageAttachmentType(a.mimeType))
	const removed = attachments.filter((a) => a.removed)
	return { images, documents, removed }
}

// What stands for a Message without text in the thread list, a quote or the map bubble: « Photo »,
// « 3 photos », the PDF's name (« Document » if hidden), or the place's name.
export function attachmentSummary(
	attachments: readonly MessageAttachment[] | undefined,
	t: TFunction,
): string {
	if (!attachments || attachments.length === 0) return ''
	const images = attachments.filter((a) => isImageAttachmentType(a.mimeType))
	if (images.length > 0) return t('workspace.messages.files.photos', { count: images.length })
	return attachments[0]?.name ?? t('workspace.messages.files.document')
}

export function messagePreviewText(
	message: LocationPreviewSource & { attachments?: readonly MessageAttachment[] },
	t: TFunction,
): string {
	const locationName = locationOnlyPreview(message, t('workspace.messages.location.self'))
	return locationName ?? (message.text || attachmentSummary(message.attachments, t))
}

// « 1,2 Mo », « 340 Ko ».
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
