// Pure helpers for the Journal's client-side PDF export, split
// out of journal-export.ts (which stays CSV/XLSX + the format-agnostic
// helpers) so each file keeps to a single rendered format — same convention
// as journal-filter.ts sitting beside both. Unlike CSV/XLSX, which stay
// deliberately raw ("données pures"), the PDF is a document meant to be
// read and classed: `kind`/`level` render translated, the timestamp renders
// locale-formatted, and the document carries a header block (identification,
// applied filters, immutability/anonymization notes) no tabular format needs.
import type { JournalExportEntry } from './journal-export'

// Pass-through functions rather than importing react-i18next here, same
// convention as journal-export.ts's own `describeAppliedFilters` `t` param.
export interface JournalPdfLabels {
	kind: (kind: JournalExportEntry['kind']) => string
	level: (level: JournalExportEntry['level']) => string
}

// One row per entry, no header row (unlike buildJournalExportRows): autotable
// takes `head`/`body` as separate arrays, so the header lives beside the PDF
// builder itself. Everything else follows the same never-invent-a-name rule
// as buildJournalExportRows.
export function buildJournalPdfRows(
	entries: JournalExportEntry[],
	labels: JournalPdfLabels,
	anonymizedAuthorLabel: string,
	locale: string,
): string[][] {
	return entries.map((entry) => [
		new Date(entry.occurredAt ?? entry.createdAt).toLocaleString(locale), // Late Message
		labels.kind(entry.kind),
		labels.level(entry.level),
		entry.author ?? anonymizedAuthorLabel,
		entry.targetLabel ?? '',
		entry.content,
	])
}

// The header block written above the table: identification (Opération/
// Organisations/Période/auteur de l'export/date d'édition), the applied
// filters ("un export partiel qui ne dit pas qu'il est partiel est un faux"),
// and the two notes a reader with no knowledge of the domain model still
// needs — that the Journal is immutable, and why an anonymized system entry
// and a nominative manual entry coexist on the same page. Every string
// arrives pre-translated, so this file stays a plain, unit-testable function
// with no react-i18next dependency. `metaLines` deliberately mirrors the
// `[label, value]` shape journal-export-menu.tsx already builds for the
// XLSX "Export" sheet's metaRows — one array of pairs assembled once by the
// caller, not two differently-shaped copies of the same six fields.
export interface JournalPdfMetaLine {
	label: string
	value: string
}

export interface JournalPdfMeta {
	title: string
	metaLines: JournalPdfMetaLine[]
	immutabilityNote: string
	anonymizedNote: string
	pageLabel: string
}

const PDF_MARGIN = 14
const PDF_TOTAL_PAGES_PLACEHOLDER = '{total_pages_count_string}'

// The PDF itself — a header block, then the same `rows` `buildJournalPdfRows`
// shaped, paginated by `jspdf-autotable`. `jspdf`/`jspdf-autotable` stay a
// lazy `import()` (loaded only when needed), same convention as
// journal-export.ts's own `xlsx` import — neither enters the workspace's
// initial bundle until the first real PDF export. Landscape: six columns,
// the last (`content`) needs the width. Page numbers use jsPDF's documented
// total-pages-placeholder trick (`putTotalPages`, applied once autoTable
// knows the final page count) rather than the page number known at draw
// time, which is only ever "so far", never the total.
export async function buildJournalPdf(
	head: string[],
	rows: string[][],
	meta: JournalPdfMeta,
): Promise<Blob> {
	const { jsPDF } = await import('jspdf')
	const autoTable = (await import('jspdf-autotable')).default
	const doc = new jsPDF({ orientation: 'landscape' })
	const pageWidth = doc.internal.pageSize.getWidth()
	const pageHeight = doc.internal.pageSize.getHeight()

	let y = PDF_MARGIN
	doc.setFontSize(14)
	doc.text(meta.title, PDF_MARGIN, y)
	y += 8

	doc.setFontSize(9)
	for (const line of meta.metaLines) {
		doc.text(`${line.label} : ${line.value}`, PDF_MARGIN, y)
		y += 5
	}
	y += 3

	doc.setFontSize(8)
	const maxWidth = pageWidth - PDF_MARGIN * 2
	// jsPDF's `text()` doesn't return the height it consumed, and the two notes
	// can each wrap to a variable number of lines depending on locale string
	// length — measure with `splitTextToSize` first so the table's `startY`
	// never overlaps a wrapped note.
	const immutabilityLines = doc.splitTextToSize(meta.immutabilityNote, maxWidth)
	doc.text(immutabilityLines, PDF_MARGIN, y)
	y += immutabilityLines.length * 4 + 2
	const anonymizedLines = doc.splitTextToSize(meta.anonymizedNote, maxWidth)
	doc.text(anonymizedLines, PDF_MARGIN, y)
	y += anonymizedLines.length * 4 + 4

	autoTable(doc, {
		head: [head],
		body: rows,
		startY: y,
		margin: { left: PDF_MARGIN, right: PDF_MARGIN },
		styles: { fontSize: 7, overflow: 'linebreak' },
		headStyles: { fillColor: [230, 230, 230], textColor: [20, 20, 20] },
		didDrawPage: (data) => {
			doc.setFontSize(7)
			doc.text(
				`${meta.pageLabel} ${data.pageNumber} / ${PDF_TOTAL_PAGES_PLACEHOLDER}`,
				pageWidth - PDF_MARGIN - 25,
				pageHeight - 6,
			)
		},
	})

	// Replaces every placeholder written by `didDrawPage` above with the final
	// page count, now that autoTable has drawn every page and it's known.
	// `putTotalPages` is `jspdf-autotable`'s own prototype patch on `jsPDF` —
	// present on every version this package pins, so a missing method means
	// the two packages have drifted apart, not a normal runtime condition to
	// degrade past: shipping the literal placeholder string in a document
	// meant to be classed and read is worse than a loud failure here.
	const withTotalPages = doc as unknown as { putTotalPages?: (exp: string) => void }
	if (!withTotalPages.putTotalPages) {
		throw new Error('jspdf-autotable did not patch putTotalPages onto this jsPDF instance')
	}
	withTotalPages.putTotalPages(PDF_TOTAL_PAGES_PLACEHOLDER)

	return doc.output('blob')
}
