import { readSendProgress } from './attachment-send-progress'
import {
	type AttachmentLaneDeps,
	QueuedFileMissingError,
	type UploadAnswer,
	classifyUpload,
	drainAttachmentLane,
} from './message-attachment-lane'
import { sendOutboxEntry } from './outbox-send'
import {
	type MessageSendEntry,
	type OutboxEntry,
	hasOutstandingEntries,
	isSendInFlight,
	nextToSend,
	recoverInterruptedSends,
} from './poi-outbox'
import { genericFailureMessageKey } from './poi-outbox-drain'
import type { AttachmentLaneEntry, QueuedAttachment } from './queued-attachment'

function file(id: string, size = 1000): QueuedAttachment {
	return {
		id,
		fileName: `${id}.jpg`,
		mimeType: 'image/jpeg',
		name: `${id}.jpg`,
		size,
	}
}

function photoMessage(id: string, files: QueuedAttachment[], createdAt = 1): AttachmentLaneEntry {
	return {
		id,
		kind: 'message-send',
		operationId: 'op',
		targetType: 'asset',
		targetAssetId: 'asset',
		text: 'Barrage au carrefour',
		createdAt,
		status: 'pending',
		attempts: 0,
		attachments: files,
	}
}

function textMessage(id: string, createdAt = 2): MessageSendEntry {
	return {
		id,
		kind: 'message-send',
		operationId: 'op',
		targetType: 'asset',
		targetAssetId: 'asset',
		text: 'Bien reçu',
		createdAt,
		status: 'pending',
		attempts: 0,
	}
}

const CREATED: UploadAnswer = { status: 201, body: '{}' }

// A fake server: stores each file id once, and each message id once, like the real routes.
function harness(initial: OutboxEntry[]) {
	let store = initial
	const storedFiles = new Map<string, number>()
	const sentMessages: AttachmentLaneEntry[] = []
	const deleted: string[] = []
	let retries = 0
	const upload = jest.fn<Promise<UploadAnswer>, Parameters<AttachmentLaneDeps['upload']>>(
		async (_entry, queued, onProgress) => {
			onProgress(queued.size / 2)
			storedFiles.set(queued.id, (storedFiles.get(queued.id) ?? 0) + 1)
			return CREATED
		},
	)
	const send = jest.fn(async (entry: AttachmentLaneEntry) => {
		if (!sentMessages.some((sent) => sent.id === entry.id)) sentMessages.push(entry)
	})
	const deps: AttachmentLaneDeps = {
		read: () => store,
		commit: async (next) => {
			store = next
		},
		upload,
		send,
		deleteFiles: async (entry) => {
			deleted.push(...entry.attachments.map((queued) => queued.fileName))
		},
		onSent: () => {},
		retryLater: () => {
			retries += 1
		},
		drained: () => {},
	}
	return {
		deps,
		upload,
		send,
		storedFiles,
		sentMessages,
		deleted,
		store: () => store,
		restart: () => {
			store = recoverInterruptedSends(JSON.parse(JSON.stringify(store)) as OutboxEntry[])
		},
		retries: () => retries,
	}
}

describe('the attachment lane', () => {
	it('a photo taken offline arrives once after a restart and the network coming back', async () => {
		const h = harness([photoMessage('m1', [file('f1')])])
		h.upload.mockRejectedValueOnce(new TypeError('Network request failed'))

		await drainAttachmentLane(h.deps)
		expect(h.store()).toHaveLength(1)
		expect(h.retries()).toBe(1)

		h.restart()
		await drainAttachmentLane(h.deps)
		await drainAttachmentLane(h.deps)

		expect(h.sentMessages.map((sent) => sent.id)).toEqual(['m1'])
		expect(h.send).toHaveBeenCalledTimes(1)
		expect(h.storedFiles.get('f1')).toBe(1)
		expect(h.store()).toEqual([])
		expect(h.deleted).toEqual(['f1.jpg'])
	})

	it('a cut in the middle resumes with the files not sent yet, under the same ids', async () => {
		const h = harness([photoMessage('m1', [file('f1'), file('f2'), file('f3')])])
		h.upload
			.mockImplementationOnce(async (_entry, queued) => {
				h.storedFiles.set(queued.id, 1)
				return CREATED
			})
			.mockRejectedValueOnce(new TypeError('Network request failed'))

		await drainAttachmentLane(h.deps)
		const waiting = h.store()[0] as AttachmentLaneEntry
		expect(waiting.status).toBe('pending')
		expect(waiting.attachments.map((queued) => queued.uploaded ?? false)).toEqual([
			true,
			false,
			false,
		])

		h.restart()
		await drainAttachmentLane(h.deps)

		expect(h.upload.mock.calls.map(([, queued]) => queued.id)).toEqual(['f1', 'f2', 'f2', 'f3'])
		expect([...h.storedFiles.entries()]).toEqual([
			['f1', 1],
			['f2', 1],
			['f3', 1],
		])
		expect(h.send).toHaveBeenCalledTimes(1)
		expect(h.store()).toEqual([])
	})

	it('a refused file stops the message with its reason, and keeps the copy for « Réessayer »', async () => {
		const h = harness([photoMessage('m1', [file('f1')])])
		h.upload.mockResolvedValueOnce({ status: 400, body: '{"error":"UNSUPPORTED_FILE_TYPE"}' })

		await drainAttachmentLane(h.deps)

		const failed = h.store()[0]
		expect(failed.status).toBe('failed')
		expect(failed.failureReason).toBe('field.messages.files.failed.type')
		expect(genericFailureMessageKey(failed.failureReason ?? '')).toBe(
			'field.messages.files.failed.type',
		)
		expect(h.send).not.toHaveBeenCalled()
		expect(h.deleted).toEqual([])
	})

	it('a copy gone from the phone fails the message with its reason, never retries it', async () => {
		const h = harness([photoMessage('m1', [file('f1')])])
		h.upload.mockRejectedValueOnce(new QueuedFileMissingError('f1'))

		await drainAttachmentLane(h.deps)

		const failed = h.store()[0]
		expect(failed.status).toBe('failed')
		expect(failed.failureReason).toBe('field.messages.files.failed.unreadable')
		expect(h.retries()).toBe(0)
		expect(h.send).not.toHaveBeenCalled()
	})

	it('a refused message.send uploads its files again on « Réessayer »', async () => {
		const h = harness([photoMessage('m1', [file('f1')])])
		h.send.mockRejectedValueOnce({ data: { httpStatus: 400 } })

		await drainAttachmentLane(h.deps)

		const failed = h.store()[0] as AttachmentLaneEntry
		expect(failed.status).toBe('failed')
		expect(failed.attachments.map((queued) => queued.uploaded)).toEqual([false])
	})

	it('shows how far the files have gone while they upload, and forgets it after', async () => {
		const h = harness([photoMessage('m1', [file('f1', 1000), file('f2', 3000)])])
		const seen: Array<number | null> = []
		h.upload.mockImplementation(async (_entry, queued, onProgress) => {
			onProgress(queued.size)
			seen.push(readSendProgress('m1'))
			return CREATED
		})

		await drainAttachmentLane(h.deps)

		expect(seen).toEqual([0.25, 1])
		expect(readSendProgress('m1')).toBeNull()
	})
})

describe('the ordered loop leaves messages with files to their lane', () => {
	it('a pending photo holds back neither a text nor the fast path', () => {
		const entries: OutboxEntry[] = [
			{ ...photoMessage('photo', [file('f1')]), status: 'sending' },
			textMessage('text'),
		]
		expect(nextToSend(entries)?.id).toBe('text')
		expect(isSendInFlight(entries)).toBe(false)
		expect(hasOutstandingEntries([entries[0]])).toBe(false)
	})

	it('message.send names the files already uploaded', async () => {
		const mutate = jest.fn(async () => ({}))
		const client = { message: { send: { mutate } } } as unknown as Parameters<
			typeof sendOutboxEntry
		>[0]
		await sendOutboxEntry(client, photoMessage('m1', [file('f1'), file('f2')]))
		expect(mutate).toHaveBeenCalledWith(
			expect.objectContaining({ id: 'm1', attachmentIds: ['f1', 'f2'] }),
		)
	})
})

describe('classifyUpload', () => {
	it.each([
		[{ status: 201, body: '{}' }, { kind: 'ok' }],
		[{ status: 200, body: '{}' }, { kind: 'ok' }],
		[
			{ status: 413, body: '{"error":"FILE_TOO_LARGE"}' },
			{ kind: 'give-up', messageKey: 'field.messages.files.failed.size' },
		],
		[
			{ status: 413, body: '' },
			{ kind: 'give-up', messageKey: 'field.messages.files.failed.size' },
		],
		[
			{ status: 400, body: '{"error":"UNREADABLE_FILE"}' },
			{ kind: 'give-up', messageKey: 'field.messages.files.failed.unreadable' },
		],
		[
			{ status: 403, body: '{"error":"FORBIDDEN"}' },
			{ kind: 'give-up', messageKey: 'field.poiOutbox.failureForbidden' },
		],
		[{ status: 502, body: 'Bad Gateway' }, { kind: 'retry' }],
	])('%j → %j', (answer, verdict) => {
		expect(classifyUpload(answer)).toEqual(verdict)
	})
})
