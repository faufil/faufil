// The green numbered badge on the Messages tab: the sum of every fil's
// unread count, "1" to "9" then "9+", nothing once everything is read.
export function totalUnreadMessages(threads: ReadonlyArray<{ unreadCount: number }>): number {
	return threads.reduce((sum, thread) => sum + thread.unreadCount, 0)
}

export function messagesTabBadge(total: number): string | undefined {
	if (total <= 0) return undefined
	return total > 9 ? '9+' : String(total)
}
