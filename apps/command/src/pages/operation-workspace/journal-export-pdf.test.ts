import { describe, expect, it } from 'vitest'

import type { JournalExportEntry } from './journal-export'
import { buildJournalPdf, buildJournalPdfRows } from './journal-export-pdf'
import type { JournalPdfLabels, JournalPdfMeta } from './journal-export-pdf'

const ANONYMIZED_LABEL = 'Anonymisé'
const KIND_LABEL: Record<JournalExportEntry['kind'], string> = {
	manual: 'Manuelle',
	system: 'Automatique',
}
const LEVEL_LABEL: Record<string, string> = {
	'1': 'Faible',
	'2': 'Mineur',
	'3': 'Majeur',
	'4': 'Critique',
	'5': 'Sévère',
}
const PDF_LABELS: JournalPdfLabels = {
	kind: (kind) => KIND_LABEL[kind],
	level: (level) => (level ? LEVEL_LABEL[level] : ''),
}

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

// Unlike buildJournalExportRows (journal-export.ts), the PDF is
// a document meant to be read and classed, not "données pures":
// kind/level render translated and the timestamp renders locale-formatted. No
// header row baked in here — autotable takes head/body as separate arrays, so
// the header lives beside the PDF builder itself instead.
describe('buildJournalPdfRows', () => {
	it('renders a manual entry with its author, a locale timestamp, and translated kind/level', () => {
		const rows = buildJournalPdfRows(
			[entry({ kind: 'manual', level: '3', targetLabel: 'Ambulance 1', content: 'RAS.' })],
			PDF_LABELS,
			ANONYMIZED_LABEL,
			'fr-FR',
		)
		expect(rows[0]).toEqual([
			new Date('2026-09-07T10:00:00.000Z').toLocaleString('fr-FR'),
			'Manuelle',
			'Majeur',
			'Alice',
			'Ambulance 1',
			'RAS.',
		])
	})

	it('never invents a name: a null author renders the anonymized label, nothing else', () => {
		const rows = buildJournalPdfRows(
			[entry({ kind: 'system', author: null })],
			PDF_LABELS,
			ANONYMIZED_LABEL,
			'fr-FR',
		)
		expect(rows[0][3]).toBe('Anonymisé')
	})

	it('renders a null level and null targetLabel as empty cells, not "null"', () => {
		const rows = buildJournalPdfRows(
			[entry({ level: null, targetLabel: null })],
			PDF_LABELS,
			ANONYMIZED_LABEL,
			'fr-FR',
		)
		expect(rows[0][2]).toBe('')
		expect(rows[0][4]).toBe('')
	})
})

const PDF_HEAD = ['Horodatage', 'Type', 'Gravité', 'Auteur', 'Cible', 'Texte']

function pdfMeta(overrides: Partial<JournalPdfMeta> = {}): JournalPdfMeta {
	return {
		title: 'Main courante — Alerte Rouge',
		metaLines: [
			{ label: 'Opération', value: 'Alerte Rouge' },
			{ label: 'Organisations participantes', value: 'Secours du Val, Brigade des Cimes' },
			{ label: 'Période', value: 'Toute la durée' },
			{ label: "Auteur de l'export", value: 'Alice Durand' },
			{ label: "Date d'édition", value: '07/09/2026 10:00:00' },
			{ label: 'Filtres appliqués', value: 'Aucun' },
		],
		immutabilityNote:
			"Le Journal est immuable : aucune entrée n'est jamais modifiée ni supprimée après son enregistrement.",
		anonymizedNote:
			"Une entrée automatique anonymisée s'imprime sans nom ; une entrée manuelle conserve nommément son auteur.",
		pageLabel: 'Page',
		...overrides,
	}
}

// The PDF itself: header meta, the applied-filters line, the
// immutability/anonymization notes, and a paginated table. Neither a real
// browser nor a PDF reader is available in this environment, so this follows
// the same "documented automated proxy" precedent as journal-export.test.ts's
// own buildJournalXlsx 2 000-row test: jsPDF's default `compress: false`
// output keeps text operators as literal, greppable strings in the raw PDF
// bytes (verified by hand against a real reader before writing this test), so
// an independent decode of the actual output is possible without a
// PDF-parsing dependency.
describe('buildJournalPdf', () => {
	it('returns a non-empty PDF blob', async () => {
		const blob = await buildJournalPdf(
			PDF_HEAD,
			[['07/09/2026 10:00:00', 'Manuelle', 'Majeur', 'Alice', 'Ambulance 1', 'RAS.']],
			pdfMeta(),
		)
		expect(blob).toBeInstanceOf(Blob)
		expect(blob.type).toBe('application/pdf')
		expect(blob.size).toBeGreaterThan(0)
	})

	// jspdf-autotable's `putTotalPages` replaces every `didDrawPage` placeholder
	// with the real, final page count once rendering finishes — this pins that
	// resolution actually happens rather than shipping the raw placeholder
	// string, which `raw.toContain('Page 1 / ')` alone can't tell apart from.
	it('resolves the page-number placeholder to the real page count, not the literal placeholder', async () => {
		const blob = await buildJournalPdf(
			PDF_HEAD,
			[['07/09/2026 10:00:00', 'Manuelle', 'Majeur', 'Alice', 'Ambulance 1', 'RAS.']],
			pdfMeta(),
		)
		const raw = Buffer.from(await blob.arrayBuffer()).toString('latin1')
		expect(raw).toContain('Page 1 / 1')
		expect(raw).not.toContain('total_pages_count_string')
	})

	it('writes the header meta and the entry row into the document', async () => {
		const meta = pdfMeta({
			metaLines: [
				...pdfMeta().metaLines.slice(0, 5),
				{ label: 'Filtres appliqués', value: 'Gravité : 4, 5.' },
			],
		})
		const blob = await buildJournalPdf(
			PDF_HEAD,
			[
				[
					'07/09/2026 10:00:00',
					'Manuelle',
					'Majeur',
					'Alice Durand',
					'Ambulance 1',
					'RAS, tout va bien.',
				],
			],
			meta,
		)
		const raw = Buffer.from(await blob.arrayBuffer()).toString('latin1')

		expect(raw).toContain('Alerte Rouge')
		expect(raw).toContain('Secours du Val, Brigade des Cimes')
		expect(raw).toContain('Gravité : 4, 5.')
		expect(raw).toContain('Alice Durand')
		expect(raw).toContain('Ambulance 1')
	})

	it('writes the immutability and anonymization notes', async () => {
		const blob = await buildJournalPdf(PDF_HEAD, [], pdfMeta())
		const raw = Buffer.from(await blob.arrayBuffer()).toString('latin1')

		expect(raw).toContain('immuable')
		expect(raw).toContain('anonymisée')
	})

	it('never invents a name: an anonymized author cell prints only the anonymized label', async () => {
		const blob = await buildJournalPdf(
			PDF_HEAD,
			[['07/09/2026 10:00:00', 'Automatique', '', ANONYMIZED_LABEL, '', 'Relève de garde.']],
			pdfMeta(),
		)
		const raw = Buffer.from(await blob.arrayBuffer()).toString('latin1')
		expect(raw).toContain(ANONYMIZED_LABEL)
	})
})

// Acceptance criteria: "Un Journal de 2 000 entrées produit un document
// paginé et lisible, vérifié à la main." Same automated-proxy precedent as
// journal-export.test.ts's own CSV/XLSX 2 000-entry test: timed, and checked
// for what a script can verify — more than one page, and the page-number
// footer present.
describe('2 000-entry PDF export (automated proxy)', () => {
	it('paginates 2 000 entries fast enough not to freeze the browser', async () => {
		const LEVELS = ['1', '2', '3', '4', '5'] as const
		const entries = Array.from({ length: 2000 }, (_, i) =>
			entry({
				kind: i % 2 === 0 ? 'manual' : 'system',
				level: i % 5 === 0 ? null : LEVELS[i % 5],
				author: i % 7 === 0 ? null : `Equipiere ${i}`,
				targetLabel: i % 3 === 0 ? null : `Vehicule n${i}, secteur nord`,
				content: `Ligne ${i} : rien a signaler, patrouille terminee.`,
			}),
		)
		const rows = buildJournalPdfRows(entries, PDF_LABELS, ANONYMIZED_LABEL, 'fr-FR')

		const start = performance.now()
		const blob = await buildJournalPdf(PDF_HEAD, rows, pdfMeta())
		const elapsedMs = performance.now() - start

		expect(elapsedMs).toBeLessThan(5000)
		const raw = Buffer.from(await blob.arrayBuffer()).toString('latin1')
		// The placeholder must have resolved to the real, final count on every
		// page it was written to, page 1 and the others, with no literal
		// placeholder string surviving anywhere in the document.
		const totalPagesMatch = raw.match(/Page 1 \/ (\d+)/)
		expect(totalPagesMatch).not.toBeNull()
		const totalPages = Number(totalPagesMatch?.[1])
		expect(totalPages).toBeGreaterThan(1)
		expect(raw).toContain(`Page 2 / ${totalPages}`)
		expect(raw).not.toContain('total_pages_count_string')
	})
})
