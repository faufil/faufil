// Pure rules behind the read side of the App PC Messages tab.

import { type ThreadTarget, formatMessageTime, sameThreadTarget } from './messages-panel-helpers'

const POSITION_TIME_GAP_MS = 5 * 60 * 1000

// One stable string per thread target (React keys, "has the open thread changed?").
export function threadTargetKey(target: ThreadTarget): string {
	return `${target.targetType}:${target.targetOrganizationId}:${target.targetTeamId}:${target.targetAssetId}`
}

export function isOwnMessage(
	authorId: string | null,
	currentUserId: string | null | undefined,
): boolean {
	return authorId !== null && authorId === currentUserId
}

// A position taken more than 5 minutes before (or after) the message is worth
// a "position à HH:MM"; 5 minutes exactly or less, the message time says it all.
export function isPositionTimeShown(createdAt: Date | string, capturedAt: Date | string): boolean {
	const gap = Math.abs(new Date(createdAt).getTime() - new Date(capturedAt).getTime())
	return gap > POSITION_TIME_GAP_MS
}

export type ThreadDateLabel =
	| { kind: 'time' }
	| { kind: 'yesterday' }
	| { kind: 'date'; withYear: boolean }

function startOfLocalDay(date: Date): number {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

// The thread list's date column: the time today, "Hier" for the previous local
// day, then a short date (with the year once it isn't this year's).
export function resolveThreadDateLabel(date: Date, now: Date): ThreadDateLabel {
	const day = startOfLocalDay(date)
	const today = startOfLocalDay(now)
	if (day === today) return { kind: 'time' }
	const yesterday = startOfLocalDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
	if (day === yesterday) return { kind: 'yesterday' }
	return { kind: 'date', withYear: date.getFullYear() !== now.getFullYear() }
}

// `locale` is the app's language, so a French interface writes "18 déc." even
// in a browser set to English.
export function formatThreadDate(
	value: Date | string,
	labels: { yesterday: string; locale: string },
	now: Date = new Date(),
): string {
	const date = new Date(value)
	const label = resolveThreadDateLabel(date, now)
	if (label.kind === 'time') return formatMessageTime(date, labels.locale)
	if (label.kind === 'yesterday') return labels.yesterday
	return new Intl.DateTimeFormat(labels.locale, {
		day: 'numeric',
		month: 'short',
		year: label.withYear ? 'numeric' : undefined,
	}).format(date)
}

// `markThreadRead` marks a whole thread at once, so what was unread when the thread
// opened is its tail: the last `unreadCount` field messages written by someone
// else, among those already there at `openedAt` (a later arrival doesn't move it).
export function findFirstUnreadMessageId(
	messages: ReadonlyArray<{
		id: string
		authorId: string | null
		isDescending: boolean
		createdAt: Date | string
	}>,
	unreadCount: number,
	currentUserId: string | null | undefined,
	openedAt: number,
): string | null {
	let remaining = unreadCount
	let firstId: string | null = null
	for (let index = messages.length - 1; index >= 0 && remaining > 0; index--) {
		const message = messages[index]
		if (!message || message.isDescending || isOwnMessage(message.authorId, currentUserId)) continue
		if (new Date(message.createdAt).getTime() > openedAt) continue
		firstId = message.id
		remaining--
	}
	return firstId
}

// "Non lus": only the threads with something unread, plus the open one, so that
// reading it doesn't pull it out from under the operator.
export function filterThreadsByUnread<T extends ThreadTarget & { unreadCount: number }>(
	threads: Array<T>,
	unreadOnly: boolean,
	selected: ThreadTarget | null,
): Array<T> {
	if (!unreadOnly) return threads
	return threads.filter((thread) => thread.unreadCount > 0 || sameThreadTarget(thread, selected))
}
