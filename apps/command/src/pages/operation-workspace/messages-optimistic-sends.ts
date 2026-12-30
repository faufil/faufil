import type { MessageLocation, MessageMention } from '@faufil/domain'

import type { DraftFile } from './message-attachments'
import type { QuotePreview } from './message-reply'
import type { ThreadTarget } from './messages-panel-helpers'

// A message the composer just sent, shown in its fil while the mutation is in flight. Not a
// queue (the outbox is the field's own; the PC is always connected): lost on reload, never
// persisted, and no `id` until the server assigns one, only a client-local `localId`.
export interface PendingSend {
	localId: string
	target: ThreadTarget
	text: string
	urgent: boolean
	quote: QuotePreview | null // Kept so « Réessayer » sends the same reply
	location?: MessageLocation | null // And the same place
	mentions?: MessageMention[] // And the same mentions
	files: DraftFile[] // Those the server holds already are skipped by « Réessayer »
	uploadedIds: string[]
	// Share of the files' bytes uploaded, 0 to 1; `null` without files.
	progress: number | null
	// The client's clock (ISO), to place it last in the transcript; the server stamps its own.
	createdAt: string
	// `uploading` can still be cancelled; once `sending`, the Message itself is on its way.
	status: 'uploading' | 'sending' | 'failed'
}

export type TranscriptSourceItem<TMessage> =
	| {
			kind: 'sent'
			id: string
			authorId: string | null
			isDescending: boolean
			createdAt: Date | string
			row: TMessage
	  }
	| {
			kind: 'pending'
			id: string
			authorId: string | null
			isDescending: true
			createdAt: string
			pending: PendingSend
	  }

// Merges the server's own messages with the composer's in-flight optimistic
// sends into one time-ordered source `groupMessagesForTranscript` can group —
// a pending send is authored by the caller themselves (`currentUserId`, `null`
// if unresolved) and is always descending (only the PC composer produces one).
export function buildTranscriptSource<
	TMessage extends {
		id: string
		authorId: string | null
		isDescending: boolean
		createdAt: Date | string
	},
>(
	messages: Array<TMessage>,
	pendingSends: Array<PendingSend>,
	currentUserId: string | null | undefined,
): Array<TranscriptSourceItem<TMessage>> {
	const sent: Array<TranscriptSourceItem<TMessage>> = messages.map((row) => ({
		kind: 'sent',
		id: row.id,
		authorId: row.authorId,
		isDescending: row.isDescending,
		createdAt: row.createdAt,
		row,
	}))
	const pending: Array<TranscriptSourceItem<TMessage>> = pendingSends.map((send) => ({
		kind: 'pending',
		id: send.localId,
		authorId: currentUserId ?? null,
		isDescending: true,
		createdAt: send.createdAt,
		pending: send,
	}))
	return [...sent, ...pending].sort(
		(a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
	)
}
