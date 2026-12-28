import { describe, expect, it } from 'vitest'

import { describeJournalExport, journalExportFormatSchema } from './journal-export'

// The PDF export announces itself through the same format
// schema csv/xlsx already validate against, so `exportEntries`'s trace can
// say "Export du Journal (PDF, …)" without a separate code path.
describe('journalExportFormatSchema', () => {
	it('accepts pdf alongside csv and xlsx', () => {
		expect(journalExportFormatSchema.parse('pdf')).toBe('pdf')
	})
})

describe('describeJournalExport', () => {
	it('describes an unfiltered export by just its format and count', () => {
		expect(describeJournalExport('csv', undefined, 42)).toBe('Export du Journal (CSV, 42 entrées).')
	})

	it('uses the singular for exactly one entry', () => {
		expect(describeJournalExport('xlsx', undefined, 1)).toBe('Export du Journal (XLSX, 1 entrée).')
	})

	it('mentions the period when the filter carries from/to', () => {
		const description = describeJournalExport(
			'csv',
			{ from: new Date(2026, 8, 1), to: new Date(2026, 8, 7) },
			3,
		)
		expect(description).toContain('Période :')
	})

	it('mentions selected levels, kinds, target types and the search query', () => {
		const description = describeJournalExport(
			'csv',
			{ levels: ['4', '5'], kinds: ['manual'], targetTypes: ['asset'], q: 'sos' },
			2,
		)
		expect(description).toContain('Gravité : 4, 5.')
		expect(description).toContain('Type : manual.')
		expect(description).toContain('Cible : asset.')
		expect(description).toContain('Recherche : « sos ».')
	})

	it('omits every optional clause for an all-empty filter object, matching the undefined case', () => {
		expect(describeJournalExport('csv', {}, 5)).toBe(describeJournalExport('csv', undefined, 5))
	})
})
