import { restoredMentions } from '@faufil/domain'
import { addDraftFiles } from './message-attachments'
import type { MessageDraft } from './message-drafts'

export type SentDraft = Pick<MessageDraft, 'text' | 'urgent' | 'replyTo' | 'files'> &
	Partial<Pick<MessageDraft, 'location' | 'mentions'>>

export const EMPTY_DRAFT: MessageDraft = {
	text: '',
	urgent: false,
	replyTo: null,
	files: [],
	refused: [],
	location: null,
	mentions: [],
}

export function isDraftEmpty(draft: MessageDraft): boolean {
	const { text, urgent, replyTo, files, refused, location } = draft // A mention needs a text
	return text === '' && !urgent && !replyTo && !location && files.length + refused.length === 0
}

export function draftFileSetters(draft: MessageDraft, write: (next: MessageDraft) => void) {
	return {
		addFiles: (files: File[]) => write({ ...draft, ...addDraftFiles(draft, files) }),
		removeFile: (id: string) => write({ ...draft, files: draft.files.filter((f) => f.id !== id) }),
		dismissRefusal: (id: string) =>
			write({ ...draft, refused: draft.refused.filter((line) => line.id !== id) }),
	}
}

// « Annuler » puts a send back in its fil, ahead of what was typed (or chosen) there since.
export function restoreIntoDraft(current: MessageDraft, sent: SentDraft): MessageDraft {
	const later = current.files.filter((file) => !sent.files.some((s) => s.id === file.id))
	return {
		...current,
		text: current.text ? `${sent.text}\n${current.text}` : sent.text,
		mentions: restoredMentions(current, sent),
		urgent: current.urgent || sent.urgent,
		replyTo: current.replyTo ?? sent.replyTo,
		files: [...sent.files, ...later],
		location: current.location ?? sent.location ?? null,
	}
}
