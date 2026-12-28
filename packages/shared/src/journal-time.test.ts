import { describe, expect, it } from 'vitest'

import { formatJournalDate, formatJournalPeriod, formatJournalTime } from './journal-time'

// Times written into Journal text read in Paris time, whatever the
// server's own zone (these pass under TZ=UTC as well as TZ=Europe/Paris).
describe('formatJournalTime', () => {
	it('writes the Paris hour without seconds in winter (UTC+1)', () => {
		// 18:18 Paris = 17:18Z; one hour later.
		const writtenAt = new Date('2026-12-22T17:18:00.109Z')
		const plannedEnd = new Date('2026-12-22T18:18:00.109Z')
		expect(formatJournalTime(plannedEnd, writtenAt)).toBe('19:18')
	})

	it('writes the Paris hour in summer (UTC+2)', () => {
		const writtenAt = new Date('2026-07-14T16:18:00Z')
		expect(formatJournalTime(new Date('2026-07-14T17:18:00Z'), writtenAt)).toBe('19:18')
	})

	it('adds the date when the time falls on another Paris day than the entry', () => {
		const writtenAt = new Date('2026-12-22T22:18:00Z') // 23:18 Paris
		const plannedEnd = new Date('2026-12-23T01:18:00Z') // 02:18 Paris, next day
		expect(formatJournalTime(plannedEnd, writtenAt)).toBe('23/12/2026 à 02:18')
	})

	it('compares days in Paris, not in UTC', () => {
		// 23:30Z on the 22nd is already 00:30 on the 23rd in Paris, same as the entry.
		const writtenAt = new Date('2026-12-22T23:10:00Z')
		expect(formatJournalTime(new Date('2026-12-22T23:30:00Z'), writtenAt)).toBe('00:30')
	})

	it('adds the date for a time on an earlier day', () => {
		const writtenAt = new Date('2026-12-23T08:00:00Z')
		expect(formatJournalTime(new Date('2026-12-22T18:18:00Z'), writtenAt)).toBe(
			'22/12/2026 à 19:18',
		)
	})
})

describe('formatJournalDate', () => {
	it('writes the Paris day of a filter starting at midnight Paris (winter)', () => {
		// Midnight on the 22nd in Paris is still the 21st in UTC.
		expect(formatJournalDate(new Date('2026-12-21T23:00:00Z'))).toBe('22/12/2026')
	})

	it('writes the Paris day of a filter starting at midnight Paris (summer)', () => {
		expect(formatJournalDate(new Date('2026-07-13T22:00:00Z'))).toBe('14/07/2026')
	})
})

describe('formatJournalPeriod', () => {
	it('writes the Paris day of a period starting at midnight in Paris', () => {
		const period = { from: new Date('2026-12-21T23:00:00Z'), to: new Date('2026-12-22T22:59:00Z') }
		expect(formatJournalPeriod(period)).toBe('Période : 22/12/2026 → 22/12/2026.')
	})

	it('leaves an open bound as an ellipsis, and nothing without a bound', () => {
		expect(formatJournalPeriod({ to: new Date('2026-12-21T23:00:00Z') })).toBe(
			'Période : … → 22/12/2026.',
		)
		expect(formatJournalPeriod({})).toBeNull()
		expect(formatJournalPeriod(undefined)).toBeNull()
	})
})
