import { useState } from 'react'

import { findFirstUnreadMessageId } from './messages-read-helpers'
import type { MessageRow } from './messages-row-types'

interface OpenedThread {
	key: string
	unreadCount: number
	at: number
}

// The first message that was unread when the thread opened, for the
// "Nouveaux messages" separator. The unread count is frozen the first time the
// thread's count is known (`null` until then), so marking the thread read right
// after doesn't move or remove the separator; opening another thread resets it.
export function useNewMessagesBoundary(
	threadKey: string,
	messages: ReadonlyArray<MessageRow>,
	unreadCount: number | null,
	currentUserId: string | null | undefined,
): string | null {
	const [opened, setOpened] = useState<OpenedThread | null>(null)
	if (unreadCount !== null && opened?.key !== threadKey) {
		setOpened({ key: threadKey, unreadCount, at: Date.now() })
	}
	if (!opened || opened.key !== threadKey) return null
	return findFirstUnreadMessageId(messages, opened.unreadCount, currentUserId, opened.at)
}
