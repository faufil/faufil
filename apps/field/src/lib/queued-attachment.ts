import type { MessageSendEntry, OutboxEntry } from './poi-outbox'

// A photo or a PDF waiting with its message in the outbox, as a copy in the app's own
// storage, its id fixed before the first upload so a resend stores nothing twice.
export interface QueuedAttachment {
	id: string
	// Relative to the copies directory (iOS moves the app's container on every update).
	fileName: string
	mimeType: string
	name: string
	size: number
	uploaded?: boolean
	refused?: boolean // The trial had no room for it (attachment-no-room.ts)
}

export type AttachmentLaneEntry = MessageSendEntry & { attachments: QueuedAttachment[] }

// A message with files goes through its own lane (message-attachment-lane.ts): the ordered
// loop skips it, so a slow upload never holds back a text, a POI or a status.
export function isAttachmentLaneEntry(entry: OutboxEntry): entry is AttachmentLaneEntry {
	return entry.kind === 'message-send' && (entry.attachments?.length ?? 0) > 0
}

// Built by `toQueuedFileView` (queued-attachment-files.ts), which knows where the copies live.
export interface QueuedFileView {
	id: string
	uri: string
	mimeType: string
	name: string
}
