import { describe, expect, it } from 'vitest'

import { messageListCursorCondition } from './message-list-pagination'

describe('messageListCursorCondition', () => {
	it.each([null, undefined])('resolves %s (no cursor — first page) to undefined', (cursor) => {
		expect(messageListCursorCondition(cursor)).toBeUndefined()
	})

	it('resolves a cursor to a keyset condition', () => {
		const condition = messageListCursorCondition({
			createdAt: new Date('2026-01-01T00:00:00.000Z').toISOString(),
			id: 'some-message-id',
		})
		expect(condition).toBeDefined()
	})
})
