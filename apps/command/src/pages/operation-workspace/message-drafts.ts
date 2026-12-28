import { useCallback, useMemo, useState } from 'react'

import type { DraftFile, RefusedFile } from './message-attachments'
import { EMPTY_DRAFT, draftFileSetters, isDraftEmpty } from './message-draft-files'
import type { QuotePreview } from './message-reply'
import type { ThreadTarget } from './messages-panel-helpers'

// One draft per fil: text, « Urgent », the quoted message and the files.
// Switching fil can never send a message meant for one Moyen to the whole
// Opération. Kept in the workspace context, it survives a change of tab.
export interface MessageDraft {
	text: string
	urgent: boolean
	replyTo: QuotePreview | null
	files: DraftFile[]
	refused: RefusedFile[]
}

export type MessageDraftMap = Readonly<Record<string, MessageDraft>>

export function threadDraftKey(target: ThreadTarget): string {
	const { targetType, targetOrganizationId, targetTeamId, targetAssetId } = target
	return [targetType, targetOrganizationId, targetTeamId, targetAssetId].join(':')
}

export function readDraft(drafts: MessageDraftMap, target: ThreadTarget): MessageDraft {
	return drafts[threadDraftKey(target)] ?? EMPTY_DRAFT
}

// An empty draft is removed, so the map only holds fils with something pending.
export function writeDraft(drafts: MessageDraftMap, target: ThreadTarget, draft: MessageDraft) {
	const key = threadDraftKey(target)
	if (isDraftEmpty(draft)) {
		if (!(key in drafts)) return drafts
		const { [key]: _removed, ...rest } = drafts
		return rest
	}
	return { ...drafts, [key]: draft }
}

// An updater reads the fil's draft as it is now, not as the caller last rendered it.
type DraftUpdate = MessageDraft | ((current: MessageDraft) => MessageDraft)

export interface MessageDrafts {
	drafts: MessageDraftMap
	setDraft: (target: ThreadTarget, draft: DraftUpdate) => void
	clearDraft: (target: ThreadTarget) => void
}

export function useMessageDrafts(): MessageDrafts {
	const [drafts, setDrafts] = useState<MessageDraftMap>({})
	const setDraft = useCallback(
		(target: ThreadTarget, draft: DraftUpdate) =>
			setDrafts((current) => {
				const next = typeof draft === 'function' ? draft(readDraft(current, target)) : draft
				return writeDraft(current, target, next)
			}),
		[],
	)
	const clearDraft = useCallback(
		(target: ThreadTarget) => setDrafts((current) => writeDraft(current, target, EMPTY_DRAFT)),
		[],
	)
	return useMemo(() => ({ drafts, setDraft, clearDraft }), [drafts, setDraft, clearDraft])
}

// The open fil's own draft, with the setters the composer needs bound to it.
export function useThreadDraft(store: MessageDrafts, target: ThreadTarget) {
	const draft = readDraft(store.drafts, target)
	return {
		...draft,
		setText: (text: string) => store.setDraft(target, { ...draft, text }),
		setUrgent: (urgent: boolean) => store.setDraft(target, { ...draft, urgent }),
		setReplyTo: (replyTo: QuotePreview | null) => store.setDraft(target, { ...draft, replyTo }),
		...draftFileSetters(draft, (next) => store.setDraft(target, next)),
		clear: () => store.clearDraft(target),
	}
}
