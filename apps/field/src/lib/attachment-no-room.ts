import { MESSAGE_ATTACHMENT_ERROR } from '@faufil/domain'

import type { UploadAnswer } from './message-attachment-lane'
import type { OutboxEntry } from './poi-outbox'
import {
	type AttachmentLaneEntry,
	type QueuedAttachment,
	isAttachmentLaneEntry,
} from './queued-attachment'

// A trial out of room refuses new files, never a text. The file
// it refuses is marked on the entry (persisted, so a restart does not upload it again), the
// others still go, and the message leaves with what fit. Only a message with nothing left,
// no text and no file, stops, with « Réessayer » and « Supprimer ».

export type MissingFileKind = 'image' | 'pdf'

// The reason under a message that stopped: « Photo non envoyée, plus de place » and its kin.
export function noRoomFailureKey(entry: AttachmentLaneEntry): string {
	const kinds = refusedFileKinds(entry)
	const kind = kinds.length === 1 ? kinds[0] : 'many'
	return `field.messages.files.notSent.${kind}`
}

export function isNoRoomAnswer(answer: UploadAnswer): boolean {
	if (answer.status !== 413) return false
	try {
		const parsed = JSON.parse(answer.body) as { error?: unknown }
		return parsed.error === MESSAGE_ATTACHMENT_ERROR.storageLimit
	} catch {
		return false
	}
}

// Changes the files of one lane entry, leaves every other entry as it is.
export function mapFiles(
	entries: readonly OutboxEntry[],
	entryId: string,
	change: (file: QueuedAttachment) => QueuedAttachment,
): OutboxEntry[] {
	return entries.map((entry) =>
		entry.id === entryId && isAttachmentLaneEntry(entry)
			? { ...entry, attachments: entry.attachments.map(change) }
			: entry,
	)
}

export function markAttachmentRefused(
	entries: readonly OutboxEntry[],
	entryId: string,
	attachmentId: string,
): OutboxEntry[] {
	return mapFiles(entries, entryId, (file) =>
		file.id === attachmentId ? { ...file, refused: true } : file,
	)
}

// « Réessayer »: the trial may have room again, every file gets its chance.
export function clearAttachmentRefusals(
	entries: readonly OutboxEntry[],
	entryId: string,
): OutboxEntry[] {
	return mapFiles(entries, entryId, ({ refused: _refused, ...file }) => file)
}

export function findLaneEntry(
	entries: readonly OutboxEntry[],
	entryId: string,
): AttachmentLaneEntry | null {
	const found = entries.find((entry) => entry.id === entryId)
	return found && isAttachmentLaneEntry(found) ? found : null
}

export function sendableAttachmentIds(files: readonly QueuedAttachment[] | undefined): string[] {
	return (files ?? []).filter((file) => !file.refused).map((file) => file.id)
}

export function nothingLeftToSend(entry: AttachmentLaneEntry): boolean {
	return entry.text.trim() === '' && sendableAttachmentIds(entry.attachments).length === 0
}

export function missingFileKind(mimeType: string): MissingFileKind {
	return mimeType === 'application/pdf' ? 'pdf' : 'image'
}

export function refusedFileKinds(entry: AttachmentLaneEntry): MissingFileKind[] {
	return entry.attachments
		.filter((file) => file.refused)
		.map((file) => missingFileKind(file.mimeType))
}

// The footer under a message that left without some of its files.
export function sentWithoutKey(kinds: readonly MissingFileKind[]): string {
	const kind = kinds.length === 1 ? kinds[0] : 'many'
	return `field.messages.status.sentWithout.${kind}`
}
