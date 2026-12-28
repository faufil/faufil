import { describe, expect, it } from 'vitest'

import { type JournalExportEntry, buildJournalExportRows } from './journal-export'
import { buildJournalPdfRows } from './journal-export-pdf'

// A late Message's entry in the exports: dated at its writing, the arrival
// beside it in the CSV's « Reçu à » only.
const HEADERS = {
	timestamp: 'Horodatage',
	receivedAt: 'Reçu à',
	kind: 'Type',
	level: 'Gravité',
	author: 'Auteur',
	target: 'Cible',
	content: 'Texte',
}

function entry(createdAt: string, occurredAt: string | null): JournalExportEntry {
	return {
		id: crypto.randomUUID(),
		createdAt: new Date(createdAt),
		occurredAt: occurredAt ? new Date(occurredAt) : null,
		kind: 'system',
		level: null,
		targetLabel: null,
		content: 'Twingo: RAS',
		author: 'Robert',
	} as unknown as JournalExportEntry
}

const LATE = entry('2026-12-23T17:31:00.000Z', '2026-12-23T14:02:00.000Z')

describe('Journal exports of a late Message', () => {
	it('CSV: the writing as its time, the arrival in « Reçu à »', () => {
		const rows = buildJournalExportRows([LATE], HEADERS, 'Anonymisé')
		expect(rows[0]?.slice(0, 2)).toEqual(['Horodatage', 'Reçu à'])
		expect(rows[1]?.slice(0, 2)).toEqual(['2026-12-23T14:02:00.000Z', '2026-12-23T17:31:00.000Z'])
	})

	it('CSV: « Reçu à » stays empty under a 2-minute gap, and without a writing time', () => {
		const close = entry('2026-12-23T17:31:00.000Z', '2026-12-23T17:30:00.000Z')
		const plain = entry('2026-12-23T17:31:00.000Z', null)
		const rows = buildJournalExportRows([close, plain], HEADERS, 'Anonymisé')
		expect(rows[1]?.slice(0, 2)).toEqual(['2026-12-23T17:30:00.000Z', ''])
		expect(rows[2]?.slice(0, 2)).toEqual(['2026-12-23T17:31:00.000Z', ''])
	})

	it('PDF: the writing as its time', () => {
		const labels = { kind: () => 'Automatique', level: () => '' }
		const rows = buildJournalPdfRows([LATE], labels, 'Anonymisé', 'fr-FR')
		expect(rows[0]?.[0]).toBe(new Date('2026-12-23T14:02:00.000Z').toLocaleString('fr-FR'))
	})
})
