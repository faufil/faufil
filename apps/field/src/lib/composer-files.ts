import { MAX_MESSAGE_ATTACHMENTS, MAX_MESSAGE_ATTACHMENT_BYTES, generateId } from '@faufil/domain'

import type { QueuedAttachment } from './queued-attachment'

// The files of a message being written: picked, shown above the field, not sent yet.
// The same three refusals as the PC (type, size, count), said on the spot.

export interface PickedFile {
	uri: string // the picker's own temporary copy
	mimeType: string
	name: string
	size: number
}

export interface DraftFile extends PickedFile {
	id: string // fixed now, kept through the outbox: what makes a resend the same file
}

export type RefusalReason = 'type' | 'size' | 'count'

export interface RefusedFile {
	id: string
	name: string
	reason: RefusalReason
}

const EXTENSION_TYPES: Record<string, string> = {
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	png: 'image/png',
	webp: 'image/webp',
	pdf: 'application/pdf',
}

// What the bytes will be, from the picker's file name: the pickers re-encode a HEIC photo
// as JPEG, and their announced type can lag behind that.
export function acceptedTypeOf(name: string, announced: string | undefined): string | null {
	const extension = name.split('.').pop()?.toLowerCase() ?? ''
	const fromName = EXTENSION_TYPES[extension]
	if (fromName) return fromName
	return announced && Object.values(EXTENSION_TYPES).includes(announced) ? announced : null
}

export function extensionOf(mimeType: string): string {
	if (mimeType === 'application/pdf') return 'pdf'
	if (mimeType === 'image/png') return 'png'
	if (mimeType === 'image/webp') return 'webp'
	return 'jpg'
}

export function addPickedFiles(
	current: readonly DraftFile[],
	incoming: readonly PickedFile[],
): { files: DraftFile[]; refused: RefusedFile[] } {
	const files = [...current]
	const refused: RefusedFile[] = []
	for (const file of incoming) {
		const type = acceptedTypeOf(file.name, file.mimeType)
		const reason: RefusalReason | null = !type
			? 'type'
			: file.size > MAX_MESSAGE_ATTACHMENT_BYTES
				? 'size'
				: files.length >= MAX_MESSAGE_ATTACHMENTS
					? 'count'
					: null
		if (reason || !type)
			refused.push({ id: generateId(), name: file.name, reason: reason ?? 'type' })
		else files.push({ ...file, mimeType: type, id: generateId() })
	}
	return { files, refused }
}

// The entry's own view of a file once it has been moved where it waits for the network.
export function toQueuedAttachment(file: DraftFile, fileName: string): QueuedAttachment {
	return { id: file.id, fileName, mimeType: file.mimeType, name: file.name, size: file.size }
}
