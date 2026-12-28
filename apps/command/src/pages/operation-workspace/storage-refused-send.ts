import { MESSAGE_ATTACHMENT_ERROR, generateId } from '@faufil/domain'

import { AttachmentUploadError } from '@/lib/message-attachment-api'

import { restoreIntoDraft } from './message-draft-files'
import type { MessageDraft, MessageDrafts } from './message-drafts'
import type { PendingSend } from './messages-optimistic-sends'
import { type Upload, uploadPendingFiles } from './pending-send-files'

// A file the trial has no room for (413 `STORAGE_LIMIT_REACHED`) is not sent,
// and neither is its Message: never silently without its file. The other files still go up;
// the Message comes back to the composer without the refused ones, each with its red line,
// and the operator chooses to send it as it is or not.

function isStorageRefusal(error: unknown): boolean {
	return (
		error instanceof AttachmentUploadError && error.code === MESSAGE_ATTACHMENT_ERROR.storageLimit
	)
}

// Thrown once every file had its try: the ids of those refused for lack of space.
export class StorageRefused extends Error {
	constructor(public fileIds: string[]) {
		super(MESSAGE_ATTACHMENT_ERROR.storageLimit)
		this.name = 'StorageRefused'
	}
}

// `uploadPendingFiles`, where a space refusal doesn't stop the next files.
export async function uploadKeepingRefusals(
	entry: PendingSend,
	options: Parameters<typeof uploadPendingFiles>[1],
): Promise<void> {
	const refused: string[] = []
	const upload: Upload = (input, uploadOptions) =>
		options.upload(input, uploadOptions).catch((error: unknown) => {
			if (!isStorageRefusal(error)) throw error
			refused.push(input.id)
		})
	await uploadPendingFiles(entry, { ...options, upload })
	if (refused.length > 0 && !options.signal.aborted) throw new StorageRefused(refused)
}

// Like « Annuler », less the refused files. Those already uploaded keep their id: sent again,
// the server answers with the same file.
export function returnStorageRefused(
	current: MessageDraft,
	sent: Pick<MessageDraft, 'text' | 'urgent' | 'replyTo' | 'files'>,
	refusedFileIds: string[],
): MessageDraft {
	const refusedIds = new Set(refusedFileIds)
	const kept = sent.files.filter((file) => !refusedIds.has(file.id))
	const lines = sent.files
		.filter((file) => refusedIds.has(file.id))
		.map((file) => ({ id: generateId(), name: file.file.name, reason: 'storage' as const }))
	const restored = restoreIntoDraft(current, { ...sent, files: kept })
	return { ...restored, refused: [...restored.refused, ...lines] }
}

// The two ways a send comes back to the fil it was meant for, whatever fil is open now.
export function sendsBackToDraft(drafts: MessageDrafts) {
	const asDraft = (entry: PendingSend) => ({ ...entry, replyTo: entry.quote })
	return {
		onCancelled: (entry: PendingSend) =>
			drafts.setDraft(entry.target, (current) => restoreIntoDraft(current, asDraft(entry))),
		onStorageRefused: (entry: PendingSend, refusedFileIds: string[]) =>
			drafts.setDraft(entry.target, (current) =>
				returnStorageRefused(current, asDraft(entry), refusedFileIds),
			),
	}
}
