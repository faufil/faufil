import { describe, expect, it } from 'vitest'

import {
	type ThreadDateLabel,
	filterThreadsByUnread,
	findFirstUnreadMessageId,
	isPositionTimeShown,
	resolveThreadDateLabel,
} from './messages-read-helpers'
import { groupMessagesForTranscript } from './messages-transcript-helpers'

const at = (iso: string) => new Date(iso)

describe('isPositionTimeShown', () => {
	it('shows nothing when the position is exactly 5 minutes older than the message', () => {
		expect(isPositionTimeShown(at('2026-12-22T10:23:00'), at('2026-12-22T10:18:00'))).toBe(false)
	})

	it('shows the position time beyond 5 minutes', () => {
		expect(isPositionTimeShown(at('2026-12-22T10:23:00'), at('2026-12-22T10:17:59'))).toBe(true)
	})

	it('shows nothing for a position taken at the message time', () => {
		expect(isPositionTimeShown('2026-12-22T10:23:00', '2026-12-22T10:23:00')).toBe(false)
	})
})

describe('resolveThreadDateLabel', () => {
	const now = at('2026-12-22T09:00:00')
	const kind = (date: Date): ThreadDateLabel['kind'] => resolveThreadDateLabel(date, now).kind

	it('gives the time for a message of today', () => {
		expect(kind(at('2026-12-22T00:01:00'))).toBe('time')
	})

	it('gives "yesterday" for a message of the previous local day, even minutes before midnight', () => {
		expect(kind(at('2026-12-21T23:59:00'))).toBe('yesterday')
		expect(kind(at('2026-12-21T00:00:00'))).toBe('yesterday')
	})

	it('gives a short date without the year for an older message of this year', () => {
		expect(resolveThreadDateLabel(at('2026-12-18T12:00:00'), now)).toEqual({
			kind: 'date',
			withYear: false,
		})
	})

	it('adds the year for a message of a previous year', () => {
		expect(resolveThreadDateLabel(at('2025-12-30T12:00:00'), now)).toEqual({
			kind: 'date',
			withYear: true,
		})
	})

	it('treats yesterday across a year change as yesterday, not as last year', () => {
		expect(resolveThreadDateLabel(at('2026-12-31T20:00:00'), at('2027-01-01T08:00:00')).kind).toBe(
			'yesterday',
		)
	})
})

describe('findFirstUnreadMessageId', () => {
	const row = (id: string, authorId: string, isDescending: boolean, minute: number) => ({
		id,
		authorId,
		isDescending,
		createdAt: new Date(2026, 11, 22, 10, minute),
	})
	const messages = [
		row('a', 'field-1', false, 1),
		row('b', 'me', true, 2),
		row('c', 'field-1', false, 3),
		row('d', 'other-op', true, 4),
		row('e', 'field-2', false, 5),
	]
	const openedAt = new Date(2026, 11, 22, 10, 30).getTime()

	it('returns null when nothing is unread', () => {
		expect(findFirstUnreadMessageId(messages, 0, 'me', openedAt)).toBeNull()
	})

	it('counts back only field messages written by someone else', () => {
		expect(findFirstUnreadMessageId(messages, 1, 'me', openedAt)).toBe('e')
		expect(findFirstUnreadMessageId(messages, 2, 'me', openedAt)).toBe('c')
	})

	it('falls back to the oldest field message when the count exceeds what is loaded', () => {
		expect(findFirstUnreadMessageId(messages, 9, 'me', openedAt)).toBe('a')
	})

	it('stays in place when a message arrives after the fil was opened', () => {
		const later = [...messages, row('f', 'field-1', false, 45)]
		expect(findFirstUnreadMessageId(later, 1, 'me', openedAt)).toBe('e')
	})
})

describe('groupMessagesForTranscript with a first unread message', () => {
	it('puts the "new messages" break before it, splitting its group', () => {
		const result = groupMessagesForTranscript(
			[
				{ id: 'm1', authorId: 'u1', isDescending: false, createdAt: new Date(2026, 7, 30, 10, 0) },
				{ id: 'm2', authorId: 'u1', isDescending: false, createdAt: new Date(2026, 7, 30, 10, 1) },
			],
			() => 'day',
			'm2',
		)
		expect(result.map((item) => item.kind)).toEqual(['day', 'group', 'new', 'group'])
	})
})

describe('filterThreadsByUnread', () => {
	const thread = (targetAssetId: string, unreadCount: number) => ({
		targetType: 'asset' as const,
		targetOrganizationId: null,
		targetTeamId: null,
		targetAssetId,
		unreadCount,
	})
	const threads = [thread('a', 0), thread('b', 2), thread('c', 0)]

	it('keeps every thread when the filter is off', () => {
		expect(filterThreadsByUnread(threads, false, null)).toHaveLength(3)
	})

	it('keeps only unread threads when the filter is on', () => {
		expect(filterThreadsByUnread(threads, true, null).map((t) => t.targetAssetId)).toEqual(['b'])
	})

	it('keeps the open thread even once it has been read', () => {
		const open = thread('c', 0)
		expect(filterThreadsByUnread(threads, true, open).map((t) => t.targetAssetId)).toEqual([
			'b',
			'c',
		])
	})
})
