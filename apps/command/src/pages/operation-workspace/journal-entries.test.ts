import { describe, expect, it } from 'vitest'

import { insertJournalEntry, journalEntryTime } from './journal-entries'

function entry(id: string, createdAt: string, occurredAt: string | null = null) {
	return { id, createdAt, occurredAt }
}

// Newest first, as `logEntry.list` returns them.
const HISTORY = [
	entry('e1710', '2026-12-23T17:10:00.000Z'),
	entry('e1500', '2026-12-23T15:00:00.000Z'),
	entry('e1400', '2026-12-23T14:00:00.000Z'),
]

describe('journalEntryTime', () => {
	it('places an entry at its occurrence when it has one', () => {
		expect(
			journalEntryTime(entry('m', '2026-12-23T17:31:00.000Z', '2026-12-23T14:02:00.000Z')),
		).toEqual(new Date('2026-12-23T14:02:00.000Z'))
	})

	it('falls back to its recording time', () => {
		expect(journalEntryTime(entry('m', '2026-12-23T17:31:00.000Z'))).toEqual(
			new Date('2026-12-23T17:31:00.000Z'),
		)
	})
})

describe('insertJournalEntry', () => {
	it('puts a live late Message at 14:02, between 15:00 and 14:00, not at the head', () => {
		const late = entry('late', '2026-12-23T17:31:00.000Z', '2026-12-23T14:02:00.000Z')
		expect(insertJournalEntry(HISTORY, late).map((e) => e.id)).toEqual([
			'e1710',
			'e1500',
			'late',
			'e1400',
		])
	})

	it('puts a fresh entry at the head', () => {
		const fresh = entry('fresh', '2026-12-23T17:31:00.000Z')
		expect(insertJournalEntry(HISTORY, fresh)[0]?.id).toBe('fresh')
	})

	it('puts an entry older than all at the end', () => {
		const old = entry('old', '2026-12-23T17:31:00.000Z', '2026-12-23T09:00:00.000Z')
		expect(insertJournalEntry(HISTORY, old).at(-1)?.id).toBe('old')
	})

	it('ignores an entry already shown', () => {
		expect(insertJournalEntry(HISTORY, HISTORY[1] as (typeof HISTORY)[number])).toHaveLength(3)
	})
})
