import { describe, expect, it } from 'vitest'

import { mergeLiveJournalEntries } from './journal-live-entries'

function logEntry(id: string, content: string, createdAt: string) {
	return {
		id,
		operationId: 'op-1',
		kind: 'manual' as const,
		level: null,
		visibility: 'ORGANIZATION' as const,
		content,
		authorId: 'u1',
		targetType: null,
		targetId: null,
		code: null,
		targetLabel: null,
		createdAt,
		occurredAt: null,
	}
}

describe('mergeLiveJournalEntries', () => {
	const smoke = logEntry('a', 'Fumée au col', '2026-12-23T14:00:00.000Z')
	const calm = logEntry('b', 'RAS', '2026-12-23T13:00:00.000Z')

	it('puts a live entry the answer lacks at its place, and skips one it holds', () => {
		const live = logEntry('c', 'Arrivée', '2026-12-23T13:30:00.000Z')
		const merged = mergeLiveJournalEntries([smoke, calm], [live, smoke], undefined)
		expect(merged.map((e) => e.id)).toEqual(['a', 'c', 'b'])
	})

	it('leaves out a live entry the active filter does not keep', () => {
		const live = logEntry('c', 'Arrivée', '2026-12-23T13:30:00.000Z')
		const merged = mergeLiveJournalEntries([smoke], [live], { q: 'fumée' })
		expect(merged.map((e) => e.id)).toEqual(['a'])
	})
})
