// Pure logic behind the thread list's own screen piece
// (messages-thread-list.tsx): grouping by nature, the header's unread total,
// the client-side search, and a row's author-prefixed preview line. Pulled out
// of messages-panel-helpers.ts (which stays the write-gate/target-resolution
// module it already was) so that file doesn't grow past its own
// filesize-baseline entry — same "extract into its own module" the checker
// itself asks for.

import { type ThreadTarget, sameThreadTarget } from './messages-panel-helpers'

// The label a quoted message's own fil is shown under (the quote preview above
// a bubble) — "Tous" for the operation target, otherwise the
// matching thread's own label, or an empty string if that thread can no
// longer be resolved (a stale/deleted reference).
export function resolveThreadLabel(
	allLabel: string,
	target: ThreadTarget,
	threads: Array<ThreadTarget & { label: string }>,
): string {
	if (target.targetType === 'operation') return allLabel
	return threads.find((thread) => sameThreadTarget(thread, target))?.label ?? ''
}

// The thread list's own grouping by "nature", one of the four interlocutor
// kinds the maquette separates the fils into. `operation` (the single "Tous"
// fil) is relabelled `broadcast` here — "Diffusion" is the group's own name,
// and a bare `operation` reads as a `ThreadTarget` leftover rather than a
// group of its own.
export type ThreadNature = 'broadcast' | 'organization' | 'team' | 'asset'

const THREAD_NATURE_ORDER: Array<ThreadNature> = ['broadcast', 'organization', 'team', 'asset']

export function threadNature(thread: { targetType: ThreadTarget['targetType'] }): ThreadNature {
	return thread.targetType === 'operation' ? 'broadcast' : thread.targetType
}

// Groups threads by nature, in the fixed display order Diffusion/Organisations/
// Équipes/Moyens (never alphabetical or arrival order) — a nature with no
// threads is omitted entirely rather than rendered as an empty heading, which
// is what already keeps the Organisations group out of a mono-Organization
// Operation (`message.threads` simply never returns one there).
export function groupThreadsByNature<T extends { targetType: ThreadTarget['targetType'] }>(
	threads: Array<T>,
): Array<{ nature: ThreadNature; threads: Array<T> }> {
	const byNature = new Map<ThreadNature, Array<T>>()
	for (const thread of threads) {
		const nature = threadNature(thread)
		const list = byNature.get(nature)
		if (list) list.push(thread)
		else byNature.set(nature, [thread])
	}
	return THREAD_NATURE_ORDER.filter((nature) => byNature.has(nature)).map((nature) => ({
		nature,
		// biome-ignore lint/style/noNonNullAssertion: guarded by the `has` filter above
		threads: byNature.get(nature)!,
	}))
}

// The thread list header's "N non lus" / "À jour" line — the caller renders
// the tie-break (0 → "À jour") itself, since that's presentation, not arithmetic.
export function sumUnreadCount(threads: Array<{ unreadCount: number }>): number {
	return threads.reduce((sum, thread) => sum + thread.unreadCount, 0)
}

// Client-side search over the thread list: the label and the last message's
// own text, case-insensitively. A blank/whitespace-only query is "no filter"
// rather than "match nothing".
export function filterThreadsByQuery<
	T extends { label: string; lastMessage: { text: string } | null },
>(threads: Array<T>, query: string): Array<T> {
	const needle = query.trim().toLowerCase()
	if (!needle) return threads
	return threads.filter(
		(thread) =>
			thread.label.toLowerCase().includes(needle) ||
			(thread.lastMessage?.text.toLowerCase().includes(needle) ?? false),
	)
}

// The thread row's preview line, prefixed by its author ("Vous : …" / "Mike :
// …") — `null` when the fil has no message yet (a brand new Moyen/Team fil),
// distinct from an empty string so the caller can render nothing rather than
// a stray " : ".
export function formatThreadPreview(
	lastMessage: { authorId: string | null; authorName: string | null; text: string } | null,
	currentUserId: string | null | undefined,
	youLabel: string,
): string | null {
	if (!lastMessage) return null
	const isMine = lastMessage.authorId !== null && lastMessage.authorId === currentUserId
	const author = isMine ? youLabel : lastMessage.authorName
	return author ? `${author} : ${lastMessage.text}` : lastMessage.text
}
