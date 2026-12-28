import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'

import {
	INITIAL_BUBBLE_QUEUE_STATE,
	reduceBubbleQueue,
	remainingBubbleMs,
} from '@/lib/message-bubble-queue'

import { type ThreadTarget, isFromField, sameThreadTarget } from './messages-panel-helpers'
import { useDocumentVisible } from './use-document-visible'
import { useEscapeToDismiss } from './use-escape-to-dismiss'

type BubbleMessage = ThreadTarget & { id: string; isDescending: boolean }

function opensBubble(
	message: BubbleMessage,
	replayActive: boolean,
	threadOnScreen: ThreadTarget | null,
): boolean {
	return !replayActive && isFromField(message) && !sameThreadTarget(message, threadOnScreen)
}

// The one bubble a field message opens on the PC map, with or without a
// position. None for a PC message, during replay, or when the message's fil is open in
// the Messages tab of a visible window (`visibleThread`).
export function useMessageBubbleQueue<TMessage extends BubbleMessage>({
	allMessages,
	replayActive,
	visibleThread = null,
}: {
	allMessages: TMessage[] | undefined
	replayActive: boolean
	visibleThread?: ThreadTarget | null
}) {
	const [queue, dispatch] = useReducer(reduceBubbleQueue, INITIAL_BUBBLE_QUEUE_STATE)
	const documentVisible = useDocumentVisible()
	const threadOnScreen = documentVisible ? visibleThread : null
	// Everything already there when the list first loads is old: mounting the map never
	// flashes a bubble for a message from forty minutes ago.
	const seenIdsRef = useRef<Set<string> | null>(null)
	useEffect(() => {
		if (!allMessages) return
		if (seenIdsRef.current === null) {
			seenIdsRef.current = new Set(allMessages.map((message) => message.id))
			return
		}
		const nowMs = Date.now()
		for (const message of allMessages) {
			if (seenIdsRef.current.has(message.id)) continue
			seenIdsRef.current.add(message.id)
			if (opensBubble(message, replayActive, threadOnScreen)) {
				dispatch({ type: 'arrived', id: message.id, nowMs })
			}
		}
	}, [allMessages, replayActive, threadOnScreen])

	// Re-armed on every change of what is open or of the hold; the reducer checks the
	// remaining time itself, so a stale timer cannot close a bubble early.
	useEffect(() => {
		if (!queue.openId || queue.held) return
		const timeout = setTimeout(
			() => dispatch({ type: 'expired', nowMs: Date.now() }),
			remainingBubbleMs(queue, Date.now()),
		)
		return () => clearTimeout(timeout)
	}, [queue])

	const openMessage = useMemo(
		() => allMessages?.find((message) => message.id === queue.openId),
		[allMessages, queue.openId],
	)
	const closeBubble = useCallback((id: string) => dispatch({ type: 'closed', id }), [])
	const holdBubble = useCallback(() => dispatch({ type: 'held', nowMs: Date.now() }), [])
	const releaseBubble = useCallback(() => dispatch({ type: 'released', nowMs: Date.now() }), [])
	// Échap closes the open bubble from anywhere: one listener, only while one is open.
	useEscapeToDismiss(!!queue.openId, () => {
		if (queue.openId) dispatch({ type: 'closed', id: queue.openId })
	})

	return {
		// Never a bubble during replay, even one opened just before it started.
		bubbleQueue: replayActive ? INITIAL_BUBBLE_QUEUE_STATE : queue,
		openMessage: replayActive ? undefined : openMessage,
		closeBubble,
		holdBubble,
		releaseBubble,
	}
}
