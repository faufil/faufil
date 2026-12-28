import { MESSAGE_ATTACHMENT_ERROR } from '@faufil/domain'

import * as noRoom from './attachment-no-room'
import { clearSendProgress, setSendProgress } from './attachment-send-progress'
import { type OutboxEntry, markFailed, markRetryable, markSending, markSent } from './poi-outbox'
import { type SendVerdict, classifySendFailure } from './poi-outbox-drain'
import {
	type AttachmentLaneEntry,
	type QueuedAttachment,
	isAttachmentLaneEntry,
} from './queued-attachment'

// The second lane of the field outbox: messages with photos or PDF, in the
// same persisted store (the bubble, the sign-out count and the wipe see them) but skipped by the
// ordered loop, so a slow file never holds back a text, a POI or a status. One message at a
// time: each file first (its id fixed at compose time), then `message.send` with its own id.

export interface UploadAnswer {
	status: number
	body: string
}

export interface AttachmentLaneDeps {
	read: () => OutboxEntry[]
	commit: (next: OutboxEntry[]) => Promise<void>
	// Resolves with the server's answer, whatever its status; rejects when none came back.
	upload: (
		entry: AttachmentLaneEntry,
		file: QueuedAttachment,
		onProgress: (sentBytes: number) => void,
	) => Promise<UploadAnswer>
	send: (entry: AttachmentLaneEntry) => Promise<void>
	deleteFiles: (entry: AttachmentLaneEntry) => Promise<void>
	onSent: (entry: AttachmentLaneEntry) => void
	// The link is down: try again on the lane's own backoff or the next connectivity change.
	retryLater: () => void
	// Nothing left to send: the backoff the lane may have climbed no longer applies.
	drained: () => void
}

// The copy waiting on the phone is gone (deleted, or never found again): a retry cannot help.
export class QueuedFileMissingError extends Error {
	constructor(attachmentId: string) {
		super(`queued file ${attachmentId} is missing`)
		this.name = 'QueuedFileMissingError'
	}
}

// The same reasons the PC gives (type, size, count), plus a file the server could not read.
const REFUSAL_KEYS: Record<string, string> = {
	[MESSAGE_ATTACHMENT_ERROR.unsupportedType]: 'field.messages.files.failed.type',
	[MESSAGE_ATTACHMENT_ERROR.tooLarge]: 'field.messages.files.failed.size',
	[MESSAGE_ATTACHMENT_ERROR.tooMany]: 'field.messages.files.failed.count',
	[MESSAGE_ATTACHMENT_ERROR.unreadable]: 'field.messages.files.failed.unreadable',
	[MESSAGE_ATTACHMENT_ERROR.invalid]: 'field.messages.files.failed.unreadable',
}

function errorCode(body: string): string | undefined {
	try {
		const parsed = JSON.parse(body) as { error?: unknown }
		return typeof parsed.error === 'string' ? parsed.error : undefined
	} catch {
		return undefined
	}
}

export function classifyUpload(answer: UploadAnswer): { kind: 'ok' } | SendVerdict {
	if (answer.status === 200 || answer.status === 201) return { kind: 'ok' }
	const refusal = REFUSAL_KEYS[errorCode(answer.body) ?? '']
	if (refusal) return { kind: 'give-up', messageKey: refusal }
	if (answer.status === 413) return { kind: 'give-up', messageKey: REFUSAL_KEYS.FILE_TOO_LARGE }
	return classifySendFailure({ data: { httpStatus: answer.status } })
}

export function nextAttachmentToSend(entries: readonly OutboxEntry[]): AttachmentLaneEntry | null {
	const pending = entries
		.filter(isAttachmentLaneEntry)
		.filter((entry) => entry.status === 'pending')
		.sort((a, b) => a.createdAt - b.createdAt)
	return pending[0] ?? null
}

// Persisted, so a restart after the third of five photos sends only the last two.
export function markAttachmentUploaded(
	entries: readonly OutboxEntry[],
	entryId: string,
	attachmentId: string,
): OutboxEntry[] {
	return noRoom.mapFiles(entries, entryId, (f) =>
		f.id === attachmentId ? { ...f, uploaded: true } : f,
	)
}

function markAttachmentsNotUploaded(entries: readonly OutboxEntry[], entryId: string) {
	return noRoom.mapFiles(entries, entryId, (file) => ({ ...file, uploaded: false }))
}

type Outcome = 'sent' | 'failed' | 'retry'

async function uploadFiles(
	deps: AttachmentLaneDeps,
	entry: AttachmentLaneEntry,
): Promise<Outcome | null> {
	const total = entry.attachments.reduce((sum, file) => sum + file.size, 0) || 1
	const skipped = entry.attachments.filter((f) => f.uploaded || f.refused)
	let done = skipped.reduce((sum, f) => sum + f.size, 0)
	setSendProgress(entry.id, done / total)
	for (const file of entry.attachments) {
		if (file.uploaded || file.refused) continue
		const answer = await deps.upload(entry, file, (sent) =>
			setSendProgress(entry.id, (done + sent) / total),
		)
		done += file.size
		if (noRoom.isNoRoomAnswer(answer)) {
			await deps.commit(noRoom.markAttachmentRefused(deps.read(), entry.id, file.id))
			continue
		}
		const verdict = classifyUpload(answer)
		if (verdict.kind === 'retry') {
			await deps.commit(markRetryable(deps.read(), entry.id))
			return 'retry'
		}
		if (verdict.kind === 'give-up') {
			await deps.commit(markFailed(deps.read(), entry.id, verdict.messageKey))
			return 'failed'
		}
		await deps.commit(markAttachmentUploaded(deps.read(), entry.id, file.id))
	}
	return null
}

async function sendOne(deps: AttachmentLaneDeps, queued: AttachmentLaneEntry): Promise<Outcome> {
	await deps.commit(markSending(deps.read(), queued.id))
	let entry = queued
	try {
		const stopped = await uploadFiles(deps, entry)
		if (stopped) return stopped
		// What the trial refused stays behind; nothing left at all, nothing goes.
		entry = noRoom.findLaneEntry(deps.read(), entry.id) ?? entry
		if (noRoom.nothingLeftToSend(entry)) {
			await deps.commit(markFailed(deps.read(), entry.id, noRoom.noRoomFailureKey(entry)))
			return 'failed'
		}
		await deps.send(entry)
	} catch (error) {
		const verdict: SendVerdict =
			error instanceof QueuedFileMissingError
				? { kind: 'give-up', messageKey: REFUSAL_KEYS[MESSAGE_ATTACHMENT_ERROR.unreadable] }
				: classifySendFailure(error)
		if (verdict.kind === 'retry') {
			await deps.commit(markRetryable(deps.read(), entry.id))
			return 'retry'
		}
		// The server forgets a file never attached to a message after a day: « Réessayer »
		// uploads them again rather than sending ids it may no longer know.
		const refused = markFailed(deps.read(), entry.id, verdict.messageKey)
		await deps.commit(markAttachmentsNotUploaded(refused, entry.id))
		return 'failed'
	} finally {
		clearSendProgress(entry.id)
	}
	await deps.commit(markSent(deps.read(), entry.id))
	deps.onSent(entry)
	await deps.deleteFiles(entry)
	return 'sent'
}

let running = false

// Only one runs at a time, like the ordered loop: two would upload the same file twice.
export async function drainAttachmentLane(deps: AttachmentLaneDeps): Promise<void> {
	if (running) return
	running = true
	try {
		let entry = nextAttachmentToSend(deps.read())
		while (entry) {
			if ((await sendOne(deps, entry)) === 'retry') {
				deps.retryLater()
				return
			}
			entry = nextAttachmentToSend(deps.read())
		}
		deps.drained()
	} finally {
		running = false
	}
}
