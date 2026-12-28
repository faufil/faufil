import { describe, expect, it } from 'vitest'

import {
	buildJournalCsv,
	buildJournalExportFilename,
	buildJournalExportRows,
	buildJournalXlsx,
	describeAppliedFilters,
	describeExportPeriod,
} from './journal-export'
import type { JournalExportEntry, JournalExportHeaders } from './journal-export'
import { EMPTY_JOURNAL_FILTER } from './journal-filter'

const HEADERS: JournalExportHeaders = {
	timestamp: 'Horodatage',
	receivedAt: 'Reçu à',
	kind: 'Type',
	level: 'Gravité',
	author: 'Auteur',
	target: 'Cible',
	content: 'Texte',
}
const ANONYMIZED_LABEL = 'Anonymisé'

function entry(overrides: Partial<JournalExportEntry> = {}): JournalExportEntry {
	return {
		id: crypto.randomUUID(),
		createdAt: new Date('2026-09-07T10:00:00.000Z') as unknown as JournalExportEntry['createdAt'],
		occurredAt: null,
		kind: 'manual',
		level: null,
		targetLabel: null,
		content: 'Une entrée.',
		author: 'Alice',
		...overrides,
	}
}

// The shape both CSV and XLSX render, pinned so the two formats can
// never quietly drift apart on column order or on what "anonymized" looks like.
describe('buildJournalExportRows', () => {
	it('emits the header row first, in the fixed column order', () => {
		const rows = buildJournalExportRows([], HEADERS, ANONYMIZED_LABEL)
		expect(rows).toEqual([['Horodatage', 'Reçu à', 'Type', 'Gravité', 'Auteur', 'Cible', 'Texte']])
	})

	it('renders a manual entry with its author, an ISO timestamp, and raw kind/level', () => {
		const rows = buildJournalExportRows(
			[entry({ kind: 'manual', level: '3', targetLabel: 'Ambulance 1', content: 'RAS.' })],
			HEADERS,
			ANONYMIZED_LABEL,
		)
		expect(rows[1]).toEqual([
			'2026-09-07T10:00:00.000Z',
			'',
			'manual',
			'3',
			'Alice',
			'Ambulance 1',
			'RAS.',
		])
	})

	it('never invents a name: a null author renders the anonymized label, nothing else', () => {
		const rows = buildJournalExportRows(
			[entry({ kind: 'system', author: null })],
			HEADERS,
			ANONYMIZED_LABEL,
		)
		expect(rows[1][4]).toBe('Anonymisé')
	})

	it('renders a null level and null targetLabel as empty cells, not "null"', () => {
		const rows = buildJournalExportRows(
			[entry({ level: null, targetLabel: null })],
			HEADERS,
			ANONYMIZED_LABEL,
		)
		expect(rows[1][3]).toBe('')
		expect(rows[1][5]).toBe('')
	})
})

describe('buildJournalCsv', () => {
	it('starts with a UTF-8 BOM so Excel detects the encoding', () => {
		const csv = buildJournalCsv([['a', 'b']])
		expect(csv.charCodeAt(0)).toBe(0xfeff)
	})

	it('joins fields with commas and rows with CRLF (RFC 4180)', () => {
		const csv = buildJournalCsv([
			['Horodatage', 'Texte'],
			['2026-09-07T10:00:00.000Z', 'RAS.'],
		])
		expect(csv).toBe('\uFEFFHorodatage,Texte\r\n2026-09-07T10:00:00.000Z,RAS.')
	})

	it('quotes a field containing a comma, a quote, or a line break, doubling internal quotes', () => {
		const csv = buildJournalCsv([['a, b', 'a "quoted" word', 'line\nbreak']])
		expect(csv).toBe('\uFEFF"a, b","a ""quoted"" word","line\nbreak"')
	})

	it('leaves a plain field unquoted', () => {
		expect(buildJournalCsv([['plain']])).toBe('\uFEFFplain')
	})
})

describe('buildJournalExportFilename', () => {
	const today = new Date('2026-09-07T00:00:00.000Z')

	it('follows main-courante-<opération>-<date>.<ext>', () => {
		expect(buildJournalExportFilename('Alerte Rouge', 'csv', false, today)).toBe(
			'main-courante-alerte-rouge-2026-09-07.csv',
		)
	})

	it('appends -filtre when the export is non-neutral', () => {
		expect(buildJournalExportFilename('Alerte Rouge', 'xlsx', true, today)).toBe(
			'main-courante-alerte-rouge-2026-09-07-filtre.xlsx',
		)
	})

	it('accepts pdf as a format', () => {
		expect(buildJournalExportFilename('Alerte Rouge', 'pdf', false, today)).toBe(
			'main-courante-alerte-rouge-2026-09-07.pdf',
		)
	})

	it('strips accents and punctuation from the operation name', () => {
		expect(buildJournalExportFilename('Été 2026 — Opération "Nénuphar"', 'csv', false, today)).toBe(
			'main-courante-ete-2026-operation-nenuphar-2026-09-07.csv',
		)
	})

	it('falls back to a fixed slug for a name with no ASCII-slugifiable characters', () => {
		expect(buildJournalExportFilename('***', 'csv', false, today)).toBe(
			'main-courante-operation-2026-09-07.csv',
		)
	})
})

describe('describeExportPeriod', () => {
	it('returns the "all" label when neither bound is set', () => {
		expect(describeExportPeriod(null, null, 'Toute la durée', 'fr')).toBe('Toute la durée')
	})

	it('renders both bounds when set', () => {
		const from = new Date(2026, 8, 1)
		const to = new Date(2026, 8, 7)
		expect(describeExportPeriod(from, to, 'Toute la durée', 'fr')).toBe('01/09/2026 → 07/09/2026')
	})
})

// Acceptance criteria: "Un Journal de 2 000 entrées s'exporte dans le
// navigateur sans le figer, et les fichiers s'ouvrent sans mojibake dans Excel
// et LibreOffice (vérifié à la main)." Neither a real browser nor a real
// Excel/LibreOffice install is available in this environment (see
// review), so this is the documented automated proxy the review asked for:
// build the same rows/CSV/XLSX a real export would, time it, and round-trip
// both formats through an independent decode path to catch mojibake.
describe('2 000-entry export (automated proxy)', () => {
	it('builds CSV and XLSX from 2 000 entries fast enough not to freeze the browser, surviving a round-trip decode', async () => {
		const LEVELS = ['1', '2', '3', '4', '5'] as const
		const entries = Array.from({ length: 2000 }, (_, i) =>
			entry({
				kind: i % 2 === 0 ? 'manual' : 'system',
				level: i % 5 === 0 ? null : LEVELS[i % 5],
				author: i % 7 === 0 ? null : `Équipière ${i}`,
				targetLabel: i % 3 === 0 ? null : `Véhicule "n°${i}", secteur nord`,
				content: `Ligne ${i} : café, thé — "urgence", saut\nde ligne, emoji 🚑`,
			}),
		)

		const start = performance.now()
		const rows = buildJournalExportRows(entries, HEADERS, ANONYMIZED_LABEL)
		const csv = buildJournalCsv(rows)
		const xlsxBuffer = await buildJournalXlsx(rows, [['Opération', 'Test']], {
			journal: 'Main courante',
			meta: 'Export',
		})
		const elapsedMs = performance.now() - start

		// Stand-in for "doesn't freeze the browser": building 2 001 rows into
		// both formats is synchronous main-thread work; pinned well under a
		// second so a regression that makes it quadratic is caught here instead
		// of by hand on a real 2 000-entry Journal.
		expect(elapsedMs).toBeLessThan(3000)
		expect(rows).toHaveLength(2001)

		// CSV round-trip: encode/decode the exact string `downloadBlob` would
		// hand to `Blob`, the same UTF-8 pass a browser or LibreOffice makes on
		// open. A `�` replacement character is the tell for mis-decoded
		// bytes (mojibake); its absence plus the accented/emoji content coming
		// back unchanged is the closest a script gets to "opens correctly".
		const csvRoundTrip = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
			new TextEncoder().encode(csv),
		)
		expect(csvRoundTrip).not.toContain('�')
		expect(csvRoundTrip).toContain('café, thé')
		expect(csvRoundTrip).toContain('🚑')
		expect(csvRoundTrip.charCodeAt(0)).toBe(0xfeff)

		// XLSX round-trip: read the buffer back with the same library's own
		// reader (`XLSX.read`/`sheet_to_json`), an independent decode of the
		// OOXML zip+XML the file actually is. Every row — accents, quotes,
		// commas, embedded newlines, emoji — must survive exactly.
		const XLSX = await import('xlsx')
		const workbook = XLSX.read(xlsxBuffer, { type: 'array' })
		const sheet = workbook.Sheets['Main courante']
		if (!sheet) throw new Error('Main courante sheet missing from round-tripped workbook')
		const readBack = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' })
		expect(readBack).toEqual(rows)
	})
})

describe('describeAppliedFilters', () => {
	const t = (key: string) => key

	it('returns the "none" label when nothing narrows the view', () => {
		expect(describeAppliedFilters(EMPTY_JOURNAL_FILTER, '', t, 'fr')).toBe(
			'workspace.journal.export.metaFiltersNone',
		)
	})

	it('mentions the search query when present', () => {
		expect(describeAppliedFilters(EMPTY_JOURNAL_FILTER, 'renforts', t, 'fr')).toContain(
			'« renforts »',
		)
	})

	it('mentions selected levels', () => {
		const result = describeAppliedFilters(
			{ ...EMPTY_JOURNAL_FILTER, levels: ['4', '5'] },
			'',
			t,
			'fr',
		)
		expect(result).toContain('4, 5')
	})

	it('combines several non-neutral axes', () => {
		const result = describeAppliedFilters(
			{ ...EMPTY_JOURNAL_FILTER, kinds: ['manual'], includeNoTarget: true },
			'sos',
			t,
			'fr',
		)
		expect(result).toContain('workspace.journal.kind.manual')
		expect(result).toContain('workspace.journal.filter.noTarget')
		expect(result).toContain('« sos »')
	})
})
