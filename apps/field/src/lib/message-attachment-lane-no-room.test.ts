import { MESSAGE_ATTACHMENT_ERROR } from '@faufil/domain'

import { clearAttachmentRefusals, refusedFileKinds } from './attachment-no-room'
import {
	type AttachmentLaneDeps,
	type UploadAnswer,
	drainAttachmentLane,
} from './message-attachment-lane'
import { type OutboxTrpcClient, sendOutboxEntry } from './outbox-send'
import {
	type OutboxEntry,
	type SosRaiseEntry,
	hasOutstandingEntries,
	isSendInFlight,
	markRetryable,
	nextToSend,
	recoverInterruptedSends,
} from './poi-outbox'
import type { AttachmentLaneEntry, QueuedAttachment } from './queued-attachment'

// A trial with no room left refuses the file, never the text.

function photo(id: string): QueuedAttachment {
	return { id, fileName: `${id}.jpg`, mimeType: 'image/jpeg', name: `${id}.jpg`, size: 1000 }
}

function pdf(id: string): QueuedAttachment {
	return { id, fileName: `${id}.pdf`, mimeType: 'application/pdf', name: `${id}.pdf`, size: 2000 }
}

function message(id: string, text: string, files: QueuedAttachment[]): AttachmentLaneEntry {
	return {
		id,
		kind: 'message-send',
		operationId: 'op',
		targetType: 'asset',
		targetAssetId: 'asset',
		text,
		createdAt: 1,
		status: 'pending',
		attempts: 0,
		attachments: files,
	}
}

const sos: SosRaiseEntry = {
	id: 'sos',
	kind: 'sos-raise',
	operationId: 'op',
	createdAt: 2,
	status: 'pending',
	attempts: 0,
}

const CREATED: UploadAnswer = { status: 201, body: '{}' }
const NO_ROOM: UploadAnswer = {
	status: 413,
	body: JSON.stringify({
		error: MESSAGE_ATTACHMENT_ERROR.storageLimit,
		remainingBytes: 0,
		requestedBytes: 1000,
	}),
}

// The server: the files in `full` find no room, every other one is stored. `message.send` goes
// through the real `sendOutboxEntry`, so the ids it carries are the ones the app would send.
function harness(initial: OutboxEntry[], full: string[]) {
	let store = initial
	const sends: Array<{ id: string; text: string; attachmentIds?: string[] }> = []
	const sentNotes: string[][] = []
	const deleted: string[] = []
	let retries = 0
	const sendFailure: { next: Error | null } = { next: null }
	const trpcClient = {
		message: {
			send: {
				mutate: jest.fn(async (input: { id: string; text: string; attachmentIds?: string[] }) => {
					if (sendFailure.next) {
						const error = sendFailure.next
						sendFailure.next = null
						throw error
					}
					if (!sends.some((sent) => sent.id === input.id)) sends.push(input)
				}),
			},
		},
	} as unknown as OutboxTrpcClient
	const upload = jest.fn<Promise<UploadAnswer>, Parameters<AttachmentLaneDeps['upload']>>(
		async (_entry, file) => (full.includes(file.id) ? NO_ROOM : CREATED),
	)
	const deps: AttachmentLaneDeps = {
		read: () => store,
		commit: async (next) => {
			store = next
		},
		upload,
		send: (entry) => sendOutboxEntry(trpcClient, entry),
		deleteFiles: async (entry) => {
			deleted.push(...entry.attachments.map((file) => file.fileName))
		},
		onSent: (entry) => {
			sentNotes.push(refusedFileKinds(entry))
		},
		retryLater: () => {
			retries += 1
		},
		drained: () => {},
	}
	return {
		deps,
		upload,
		sends,
		sentNotes,
		deleted,
		sendFailure,
		store: () => store,
		setStore: (next: OutboxEntry[]) => {
			store = next
		},
		restart: () => {
			store = recoverInterruptedSends(JSON.parse(JSON.stringify(store)) as OutboxEntry[])
		},
		retries: () => retries,
	}
}

describe('the attachment lane, trial out of room', () => {
	it('a message written offline with a photo: the text arrives once, without the photo', async () => {
		const h = harness([message('m1', 'Arbre sur la route', [photo('f1')])], ['f1'])

		await drainAttachmentLane(h.deps)
		await drainAttachmentLane(h.deps)

		expect(h.sends).toEqual([
			expect.objectContaining({ id: 'm1', text: 'Arbre sur la route', attachmentIds: [] }),
		])
		expect(h.upload).toHaveBeenCalledTimes(1) // a refusal for room is not retried
		expect(h.sentNotes).toEqual([['image']]) // what the author's bubble says
		expect(h.deleted).toEqual(['f1.jpg']) // the refused copy goes with the sent message
		expect(h.store()).toEqual([])
		expect(h.retries()).toBe(0)
	})

	it('app closed between the refusal and the text: the text leaves on reopening', async () => {
		const h = harness([message('m1', 'Arbre sur la route', [photo('f1')])], ['f1'])
		h.sendFailure.next = new TypeError('Network request failed')

		await drainAttachmentLane(h.deps)
		expect(h.sends).toEqual([])
		expect(h.retries()).toBe(1)

		h.restart()
		await drainAttachmentLane(h.deps)

		expect(h.upload).toHaveBeenCalledTimes(1) // the refusal survived the restart
		expect(h.sends).toEqual([expect.objectContaining({ id: 'm1', attachmentIds: [] })])
		expect(h.sentNotes).toEqual([['image']])
	})

	it('several files: those that fit leave, the others are named', async () => {
		const h = harness([message('m1', 'Voir pièces', [photo('f1'), pdf('f2'), photo('f3')])], ['f2'])

		await drainAttachmentLane(h.deps)

		expect(h.sends).toEqual([expect.objectContaining({ attachmentIds: ['f1', 'f3'] })])
		expect(h.sentNotes).toEqual([['pdf']])
	})

	it('a photo alone refused sends no empty message, and waits for « Réessayer »', async () => {
		const h = harness([message('m1', '', [photo('f1')])], ['f1'])

		await drainAttachmentLane(h.deps)

		expect(h.sends).toEqual([])
		expect(h.deleted).toEqual([]) // its copy stays for « Réessayer »
		expect(h.retries()).toBe(0)
		expect(h.store()).toEqual([
			expect.objectContaining({
				id: 'm1',
				status: 'failed',
				failureReason: 'field.messages.files.notSent.image',
			}),
		])

		// Room freed on the PC, then « Réessayer »: the photo gets its chance again.
		h.upload.mockResolvedValueOnce(CREATED)
		h.setStore(clearAttachmentRefusals(markRetryable(h.store(), 'm1'), 'm1'))
		await drainAttachmentLane(h.deps)
		expect(h.sends).toEqual([expect.objectContaining({ id: 'm1', attachmentIds: ['f1'] })])
	})

	it('a SOS goes out meanwhile: the ordered loop never waits on the refused message', async () => {
		const h = harness([message('m1', '', [photo('f1')]), sos], ['f1'])

		await drainAttachmentLane(h.deps)

		expect(nextToSend(h.store())).toEqual(sos)
		expect(isSendInFlight(h.store())).toBe(false)
		expect(hasOutstandingEntries(h.store().filter((entry) => entry.id !== 'sos'))).toBe(false)
	})

	it('any other failure keeps the usual rule: the photo is retried, the text never leaves without it', async () => {
		const h = harness([message('m1', 'Arbre sur la route', [photo('f1')])], [])
		h.upload.mockResolvedValueOnce({ status: 503, body: '' })
		h.upload.mockRejectedValueOnce(new TypeError('Network request failed'))

		await drainAttachmentLane(h.deps)
		await drainAttachmentLane(h.deps)
		expect(h.sends).toEqual([])
		expect(h.retries()).toBe(2)

		await drainAttachmentLane(h.deps)
		expect(h.sends).toEqual([expect.objectContaining({ attachmentIds: ['f1'] })])
		expect(h.sentNotes).toEqual([[]])
	})

	it('a file too large stays a refusal of the whole message, as before', async () => {
		const h = harness([message('m1', 'Arbre sur la route', [photo('f1')])], [])
		h.upload.mockResolvedValueOnce({
			status: 413,
			body: JSON.stringify({ error: MESSAGE_ATTACHMENT_ERROR.tooLarge }),
		})

		await drainAttachmentLane(h.deps)

		expect(h.sends).toEqual([])
		expect(h.store()).toEqual([
			expect.objectContaining({
				status: 'failed',
				failureReason: 'field.messages.files.failed.size',
			}),
		])
	})
})
