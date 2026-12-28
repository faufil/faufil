import type { AttachmentUpload } from '@/lib/message-attachment-api'

import type { PendingSend } from './messages-optimistic-sends'
import { toThreadInputFields } from './messages-panel-helpers'

// The two halves of a send with files: the files go up first, each under its own
// id, then the Message under the pending send's id. A retry after a cut sends neither a
// file nor a Message twice.

export type Upload = (
	upload: AttachmentUpload,
	options: { signal: AbortSignal; onProgress: (loadedBytes: number) => void },
) => Promise<void>

export type SendInput = ReturnType<typeof toThreadInputFields> & {
	id: string
	operationId: string
	text: string
	urgent: boolean
	replyToMessageId?: string
	attachmentIds?: string[]
}

export function isAbort(error: unknown): boolean {
	return error instanceof DOMException && error.name === 'AbortError'
}

// Uploads what the server doesn't hold yet, reporting the share of bytes gone up.
export async function uploadPendingFiles(
	entry: PendingSend,
	options: {
		operationId: string
		upload: Upload
		signal: AbortSignal
		onChange: (change: Pick<PendingSend, 'progress'> & Partial<PendingSend>) => void
	},
) {
	const uploaded = new Set(entry.uploadedIds)
	const total = entry.files.reduce((sum, { file }) => sum + file.size, 0) || 1
	let done = entry.files.reduce((sum, f) => sum + (uploaded.has(f.id) ? f.file.size : 0), 0)
	const target = toThreadInputFields(entry.target)
	for (const { id, file } of entry.files) {
		if (uploaded.has(id)) continue
		await options.upload(
			{ id, file, operationId: options.operationId, target },
			{
				signal: options.signal,
				onProgress: (loaded) => options.onChange({ progress: (done + loaded) / total }),
			},
		)
		done += file.size
		uploaded.add(id)
		options.onChange({ uploadedIds: [...uploaded], progress: done / total })
	}
}

// The reply goes to the open fil; the quote never changes the target.
export function toSendInput(entry: PendingSend, operationId: string): SendInput {
	const attachmentIds = entry.files.map((file) => file.id)
	return {
		id: entry.localId,
		operationId,
		...toThreadInputFields(entry.target),
		text: entry.text,
		urgent: entry.urgent,
		replyToMessageId: entry.quote?.id,
		attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
	}
}

export function newPendingSend(
	target: PendingSend['target'],
	message: Pick<PendingSend, 'text' | 'urgent' | 'quote'> & Partial<Pick<PendingSend, 'files'>>,
	localId: string,
): PendingSend {
	const files = message.files ?? []
	return {
		text: message.text,
		urgent: message.urgent,
		quote: message.quote,
		files,
		uploadedIds: [],
		progress: files.length > 0 ? 0 : null,
		localId,
		target,
		createdAt: new Date().toISOString(),
		status: files.length > 0 ? 'uploading' : 'sending',
	}
}
