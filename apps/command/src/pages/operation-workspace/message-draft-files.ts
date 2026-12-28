import { addDraftFiles } from './message-attachments'
import type { MessageDraft } from './message-drafts'

// A draft's files and refusal lines, kept per fil like its text.

export const EMPTY_DRAFT: MessageDraft = {
	text: '',
	urgent: false,
	replyTo: null,
	files: [],
	refused: [],
}

export function isDraftEmpty(draft: MessageDraft): boolean {
	const { text, urgent, replyTo, files, refused } = draft
	return text === '' && !urgent && !replyTo && files.length === 0 && refused.length === 0
}

// The paperclip, a drop and a paste all call `addFiles`.
export function draftFileSetters(draft: MessageDraft, write: (next: MessageDraft) => void) {
	return {
		addFiles: (files: File[]) => write({ ...draft, ...addDraftFiles(draft, files) }),
		removeFile: (id: string) => write({ ...draft, files: draft.files.filter((f) => f.id !== id) }),
		dismissRefusal: (id: string) =>
			write({ ...draft, refused: draft.refused.filter((line) => line.id !== id) }),
	}
}

// « Annuler » on a send puts its text and files back in the fil it was meant for, ahead of
// whatever was typed there since.
export function restoreIntoDraft(
	current: MessageDraft,
	sent: Pick<MessageDraft, 'text' | 'urgent' | 'replyTo' | 'files'>,
): MessageDraft {
	const later = current.files.filter((file) => !sent.files.some((s) => s.id === file.id))
	return {
		...current,
		text: current.text ? `${sent.text}\n${current.text}` : sent.text,
		urgent: current.urgent || sent.urgent,
		replyTo: current.replyTo ?? sent.replyTo,
		files: [...sent.files, ...later],
	}
}
