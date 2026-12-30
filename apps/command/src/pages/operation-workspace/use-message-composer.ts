import { type KeyboardEvent, type RefObject, useLayoutEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { trimWithMentions } from '@faufil/domain'
import { type MessageDrafts, useThreadDraft } from './message-drafts'
import { quoteForReply } from './message-reply'
import { COMPOSER_MAX_HEIGHT_PX } from './messages-composer'
import {
	type ThreadTarget,
	clampComposerHeightPx,
	shouldSendOnKeyDown,
} from './messages-panel-helpers'
import type { MessageRow } from './messages-row-types'
import type { OutgoingMessage } from './use-pending-sends'

// The open fil's composer: its draft, sending it, and « Répondre » from the conversation.
export function useMessageComposer({
	drafts,
	target,
	canSend,
	composerRef,
	assetNameById,
	sendMessage,
}: {
	drafts: MessageDrafts
	target: ThreadTarget
	canSend: boolean
	composerRef: RefObject<HTMLTextAreaElement | null>
	assetNameById: Map<string, string>
	sendMessage: (target: ThreadTarget, message: OutgoingMessage) => void
}) {
	const { t } = useTranslation()
	const threadDraft = useThreadDraft(drafts, target)
	const { text, urgent, replyTo, files, location, mentions } = threadDraft

	// biome-ignore lint/correctness/useExhaustiveDependencies: `text` is read via the DOM ref, but is exactly what should re-trigger the measurement
	useLayoutEffect(() => {
		const textarea = composerRef.current
		if (!textarea) return
		textarea.style.height = 'auto'
		textarea.style.height = `${clampComposerHeightPx(textarea.scrollHeight, COMPOSER_MAX_HEIGHT_PX)}px`
	}, [text, composerRef])

	function send() {
		// With files or a place, the text is optional.
		if (!canSend || (!text.trim() && files.length === 0 && !location)) return
		const sent = trimWithMentions(text, mentions)
		sendMessage(target, { ...sent, urgent, quote: replyTo, files, location })
		threadDraft.clear()
	}

	// Quoting never changes the target: the reply goes to the open fil.
	function reply(message: MessageRow) {
		threadDraft.setReplyTo(quoteForReply(message, assetNameById, t))
		composerRef.current?.focus()
	}

	function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
		if (!shouldSendOnKeyDown(event.key, event.shiftKey)) return
		event.preventDefault()
		send()
	}

	return {
		threadDraft,
		send,
		reply,
		handleKeyDown,
		cancelReply: () => threadDraft.setReplyTo(null),
	}
}
