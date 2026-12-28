import { useEffect, useState } from 'react'

import type { PendingThread } from './pending-thread'
import { scrollToMessage } from './use-transcript-scroll'

// « Voir le message » from the Fichiers tab: once the fil's messages are there, the
// conversation scrolls to that Message instead of staying on the latest. Remembered here,
// since the panel clears `pendingThread` as soon as it has opened the fil.
export function useFocusPendingMessage(
	pendingThread: PendingThread | null,
	messages: ReadonlyArray<{ id: string }> | undefined,
) {
	const [focusId, setFocusId] = useState<string | null>(null)

	useEffect(() => {
		if (pendingThread?.focusMessageId) setFocusId(pendingThread.focusMessageId)
	}, [pendingThread])

	useEffect(() => {
		if (!focusId || !messages?.some((message) => message.id === focusId)) return
		setFocusId(null)
		// After the transcript's own jump to the latest message (a layout effect).
		requestAnimationFrame(() =>
			scrollToMessage(document.querySelector<HTMLElement>('[role="log"]'), focusId),
		)
	}, [focusId, messages])
}
