// The pure decision behind the Messages-tab unread dot, collapsed
// to a single source: the server's own per-fil `unreadCount`
// (`message.threads`, itself derived from `message_reads.readAt` — a real
// DB row, not a device-local marker). Before this ADR there were two sources
// (a Broadcast's server `readAt` and a device-local Chat d'équipe
// last-seen marker) — the Chat d'équipe half is gone, and
// what remains no longer needs a device-local fallback at all: `readAt`
// survives a reinstall, unlike the old marker.
//
// Kept a plain function (no hooks, no I/O), same "pure and unit-testable"
// precedent as before.
export function hasUnreadMessages(threads: ReadonlyArray<{ unreadCount: number }>): boolean {
	return threads.some((thread) => thread.unreadCount > 0)
}
