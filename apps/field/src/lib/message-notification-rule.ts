// No notification for the caller's own message (same self/other distinction the merged fil's
// rendering draws). A field reply reaching another device's merged fil
// stays visible there but never alerts it: only the PC is alerted. `isDescending` is the
// author-role discriminant.
export function ringsForMessage(
	message: { authorId: string | null; isDescending: boolean },
	selfUserId: string | undefined,
): boolean {
	return message.authorId !== selfUserId && message.isDescending
}
