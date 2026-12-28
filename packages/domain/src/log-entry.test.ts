import { describe, expect, it } from 'vitest'

import {
	type LogEntry,
	createLogEntryInputSchema,
	logEntryFilterSchema,
	matchesLogEntryFilter,
} from './log-entry'

const baseEntry: LogEntry = {
	id: '11111111-1111-1111-1111-111111111111',
	operationId: '22222222-2222-2222-2222-222222222222',
	authorId: 'author-1',
	kind: 'manual',
	content: 'Renforts envoyés au secteur Nord',
	visibility: 'OPERATION',
	targetType: null,
	targetId: null,
	targetLabel: null,
	code: null,
	level: null,
	createdAt: new Date('2026-08-10T12:00:00.000Z'),
	occurredAt: null,
}

// The filter schema's wire form: every axis optional, an absent filter (or a
// filter with every axis omitted) constrains nothing.
describe('logEntryFilterSchema', () => {
	it('parses an empty filter — every axis absent', () => {
		expect(logEntryFilterSchema.parse({})).toEqual({})
	})

	// A tRPC input with no data transformer: the client sends ISO strings. This
	// crosses the serialisation boundary in-process tests never touch, the gap that
	// shipped a 400 to prod for the Journal date filter.
	it('coerces the ISO string form the client actually sends into Dates', () => {
		const fromIso = '2026-08-10T06:19:47.703Z'
		const toIso = '2026-08-10T18:19:47.703Z'

		const parsed = logEntryFilterSchema.parse({ from: fromIso, to: toIso })
		expect(parsed.from).toBeInstanceOf(Date)
		expect(parsed.to).toBeInstanceOf(Date)
		expect(parsed.from?.toISOString()).toBe(fromIso)
		expect(parsed.to?.toISOString()).toBe(toIso)
	})
})

describe('matchesLogEntryFilter', () => {
	it('matches any entry when every axis is omitted', () => {
		expect(matchesLogEntryFilter(baseEntry, {})).toBe(true)
		expect(
			matchesLogEntryFilter({ ...baseEntry, kind: 'system', level: '5', targetType: 'asset' }, {}),
		).toBe(true)
	})

	it('levels axis: matches an entry whose level is in the list, refuses one that is not', () => {
		const entry = { ...baseEntry, level: '3' as const }
		expect(matchesLogEntryFilter(entry, { levels: ['2', '3'] })).toBe(true)
		expect(matchesLogEntryFilter(entry, { levels: ['1'] })).toBe(false)
	})

	it('levels axis: a null level is excluded unless includeNoLevel is set', () => {
		const entry = { ...baseEntry, level: null }
		expect(matchesLogEntryFilter(entry, { levels: ['3'] })).toBe(false)
		expect(matchesLogEntryFilter(entry, { levels: ['3'], includeNoLevel: true })).toBe(true)
	})

	it('kinds axis: refuses an entry whose kind is not in the list', () => {
		expect(matchesLogEntryFilter({ ...baseEntry, kind: 'system' }, { kinds: ['manual'] })).toBe(
			false,
		)
		expect(matchesLogEntryFilter({ ...baseEntry, kind: 'manual' }, { kinds: ['manual'] })).toBe(
			true,
		)
	})

	it('targetTypes axis: a null targetType is excluded unless includeNoTarget is set', () => {
		const entry = { ...baseEntry, targetType: null }
		expect(matchesLogEntryFilter(entry, { targetTypes: ['asset'] })).toBe(false)
		expect(matchesLogEntryFilter(entry, { targetTypes: ['asset'], includeNoTarget: true })).toBe(
			true,
		)
		expect(
			matchesLogEntryFilter({ ...entry, targetType: 'asset' }, { targetTypes: ['asset'] }),
		).toBe(true)
	})

	it('from/to bounds are inclusive', () => {
		const from = new Date('2026-08-10T10:00:00.000Z')
		const to = new Date('2026-08-10T14:00:00.000Z')

		expect(matchesLogEntryFilter({ ...baseEntry, createdAt: from }, { from, to })).toBe(true)
		expect(matchesLogEntryFilter({ ...baseEntry, createdAt: to }, { from, to })).toBe(true)
		expect(
			matchesLogEntryFilter(
				{ ...baseEntry, createdAt: new Date(from.getTime() - 1) },
				{ from, to },
			),
		).toBe(false)
		expect(
			matchesLogEntryFilter({ ...baseEntry, createdAt: new Date(to.getTime() + 1) }, { from, to }),
		).toBe(false)
	})

	it('q matches case-insensitively against content or targetLabel', () => {
		const entry = { ...baseEntry, content: 'Ambulance en route', targetLabel: 'Poste de secours' }
		expect(matchesLogEntryFilter(entry, { q: 'AMBULANCE' })).toBe(true)
		expect(matchesLogEntryFilter(entry, { q: 'secours' })).toBe(true)
		expect(matchesLogEntryFilter(entry, { q: 'incendie' })).toBe(false)
	})

	it('q against a null targetLabel only checks content', () => {
		const entry = { ...baseEntry, content: 'Contact au nord', targetLabel: null }
		expect(matchesLogEntryFilter(entry, { q: 'contact' })).toBe(true)
		expect(matchesLogEntryFilter(entry, { q: 'secours' })).toBe(false)
	})

	it('combines axes with AND — every specified axis must pass', () => {
		const entry = { ...baseEntry, kind: 'system' as const, level: '4' as const }
		expect(matchesLogEntryFilter(entry, { kinds: ['system'], levels: ['4'] })).toBe(true)
		expect(matchesLogEntryFilter(entry, { kinds: ['manual'], levels: ['4'] })).toBe(false)
	})
})

// free-text `content` had no `.max()` (a 100,000-character entry was
// accepted and stored, reproduced by probe).
describe('createLogEntryInputSchema — content length bound', () => {
	it('rejects an absurdly long entry', () => {
		expect(() =>
			createLogEntryInputSchema.parse({
				operationId: '22222222-2222-2222-2222-222222222222',
				content: 'x'.repeat(100_000),
				visibility: 'OPERATION',
			}),
		).toThrow()
	})
})
