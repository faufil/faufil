import { describe, expect, it } from 'vitest'

import {
	EMPTY_JOURNAL_FILTER,
	countActiveJournalFilterAxes,
	toLogEntryFilter,
	toggleInArray,
} from './journal-filter'

// The Filtrer menu's pure state → `logEntry.list` input translation, kept out of
// the JSX so it can be pinned by a test instead of eyeballed. Must agree with
// `logEntryFilterSchema`/`buildFilterCondition` (packages/shared/src/routers/log-entry.ts)
// on the "omitted axis ⇒ no constraint" contract.
describe('toLogEntryFilter', () => {
	it('returns undefined when nothing is active, so an unfiltered panel changes nothing server-side', () => {
		expect(toLogEntryFilter(EMPTY_JOURNAL_FILTER, '')).toBeUndefined()
	})

	it('returns undefined for a blank search query, not an empty-string `q`', () => {
		expect(toLogEntryFilter(EMPTY_JOURNAL_FILTER, '   ')).toBeUndefined()
	})

	it('carries selected levels', () => {
		expect(toLogEntryFilter({ ...EMPTY_JOURNAL_FILTER, levels: ['4', '5'] }, '')).toEqual({
			levels: ['4', '5'],
		})
	})

	it('carries includeNoLevel only alongside a truthy axis of its own', () => {
		expect(toLogEntryFilter({ ...EMPTY_JOURNAL_FILTER, includeNoLevel: true }, '')).toEqual({
			includeNoLevel: true,
		})
	})

	it('carries kinds', () => {
		expect(toLogEntryFilter({ ...EMPTY_JOURNAL_FILTER, kinds: ['system'] }, '')).toEqual({
			kinds: ['system'],
		})
	})

	it('carries targetTypes and includeNoTarget together', () => {
		expect(
			toLogEntryFilter(
				{ ...EMPTY_JOURNAL_FILTER, targetTypes: ['asset', 'poi'], includeNoTarget: true },
				'',
			),
		).toEqual({ targetTypes: ['asset', 'poi'], includeNoTarget: true })
	})

	it('carries the period bounds', () => {
		const from = new Date(2026, 7, 10, 8, 0)
		const to = new Date(2026, 7, 10, 18, 0)
		expect(toLogEntryFilter({ ...EMPTY_JOURNAL_FILTER, from, to }, '')).toEqual({ from, to })
	})

	it('carries a trimmed search query as q', () => {
		expect(toLogEntryFilter(EMPTY_JOURNAL_FILTER, '  renforts  ')).toEqual({ q: 'renforts' })
	})

	it('combines every axis at once', () => {
		const from = new Date(2026, 7, 10, 8, 0)
		expect(
			toLogEntryFilter({ ...EMPTY_JOURNAL_FILTER, levels: ['5'], kinds: ['manual'], from }, 'sos'),
		).toEqual({ levels: ['5'], kinds: ['manual'], from, q: 'sos' })
	})
})

describe('countActiveJournalFilterAxes', () => {
	it('counts zero for the empty filter', () => {
		expect(countActiveJournalFilterAxes(EMPTY_JOURNAL_FILTER)).toBe(0)
	})

	it('counts one axis for levels alone, even with several values selected', () => {
		expect(countActiveJournalFilterAxes({ ...EMPTY_JOURNAL_FILTER, levels: ['1', '2', '3'] })).toBe(
			1,
		)
	})

	it('counts includeNoLevel as the level axis', () => {
		expect(countActiveJournalFilterAxes({ ...EMPTY_JOURNAL_FILTER, includeNoLevel: true })).toBe(1)
	})

	it('counts the period as one axis whether one or both bounds are set', () => {
		expect(countActiveJournalFilterAxes({ ...EMPTY_JOURNAL_FILTER, from: new Date() })).toBe(1)
	})

	it('sums independent axes', () => {
		expect(
			countActiveJournalFilterAxes({
				...EMPTY_JOURNAL_FILTER,
				levels: ['5'],
				kinds: ['system'],
				targetTypes: ['asset'],
				from: new Date(),
			}),
		).toBe(4)
	})
})

describe('toggleInArray', () => {
	it('adds a value not yet present', () => {
		expect(toggleInArray(['a'], 'b')).toEqual(['a', 'b'])
	})

	it('removes a value already present', () => {
		expect(toggleInArray(['a', 'b'], 'a')).toEqual(['b'])
	})
})
