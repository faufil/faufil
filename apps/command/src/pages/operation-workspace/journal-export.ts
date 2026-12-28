// Pure helpers for the Journal's client-side CSV/XLSX export: row
// shaping (shared by both formats, so the XLSX sheet carries
// the same columns as the CSV), RFC 4180 CSV escaping, the download trigger, the
// export filename, and the human-readable period/filter summaries shown in the
// XLSX "Export" metadata sheet. Kept out of the menu component's JSX so each is
// unit-testable on its own — same convention as journal-filter.ts beside it.
import { csvText } from '@faufil/domain'

import type { RouterOutputs } from '@/lib/trpc'

import { journalExportTimes } from './journal-entries'
import type { JournalFilterState } from './journal-filter'

export type JournalExportEntry = RouterOutputs['logEntry']['exportEntries'][number]

export interface JournalExportHeaders {
	timestamp: string
	receivedAt: string
	kind: string
	level: string
	author: string
	target: string
	content: string
}

// One header row plus one row per entry, in the fixed column order every
// consumer (CSV, XLSX) renders. Values are deliberately raw/untranslated — `kind`
// stays `manual`/`system`, `level` stays its digit: the CSV is
// pure data, and both formats must agree on more than just column order.
export function buildJournalExportRows(
	entries: JournalExportEntry[],
	headers: JournalExportHeaders,
	anonymizedAuthorLabel: string,
): string[][] {
	return [
		[
			headers.timestamp,
			headers.receivedAt,
			headers.kind,
			headers.level,
			headers.author,
			headers.target,
			headers.content,
		],
		...entries.map((entry) => [
			...journalExportTimes(entry),
			entry.kind,
			entry.level ?? '',
			// Never invented: the server already
			// resolved this to the permanent manual snapshot, the live system-event
			// actor, or `null` once a system entry is anonymized — this
			// label only ever stands in for that last, explicit case.
			entry.author ?? anonymizedAuthorLabel,
			entry.targetLabel ?? '',
			entry.content,
		]),
	]
}

// RFC 4180 quoting and the formula guard both come from `csvText`, the rule the
// Operation's export uses too: Journal text is written by members, and a
// cell starting with `=` must not run when someone else opens the file. The XLSX
// needs no such guard: SheetJS stores these values as text cells, never formulas.
export function buildJournalCsv(rows: string[][]): string {
	const body = rows.map((row) => row.map(csvText).join(',')).join('\r\n')
	// UTF-8 BOM: without it, Excel (unlike LibreOffice) guesses Latin-1 and
	// mangles every accented character in the file.
	return `\uFEFF${body}`
}

// The XLSX workbook itself — "Main courante" (the same `rows` the CSV renders)
// plus "Export" (the metadata sheet journal-export-menu.tsx assembles from
// `describeExportPeriod`/`describeAppliedFilters`). Extracted out of the menu
// component for the same reason as the rest of this file: a 2 000-row export
// needs to be exercised and timed without mounting
// React. `xlsx` stays a lazy `import()` here too, so it's still absent from the
// workspace's initial bundle until the first real export.
export async function buildJournalXlsx(
	rows: string[][],
	metaRows: string[][],
	sheetNames: { journal: string; meta: string },
): Promise<ArrayBuffer> {
	const XLSX = await import('xlsx')
	const workbook = XLSX.utils.book_new()
	XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), sheetNames.journal)
	XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(metaRows), sheetNames.meta)
	return XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
}

export function downloadBlob(filename: string, blob: Blob): void {
	const url = URL.createObjectURL(blob)
	const link = document.createElement('a')
	link.href = url
	link.download = filename
	document.body.appendChild(link)
	link.click()
	document.body.removeChild(link)
	setTimeout(() => URL.revokeObjectURL(url), 60_000) // Safari on iPhone needs it a while
}

// Strips combining diacritical marks left behind by NFD normalization (the
// Unicode "Mn" general category, e.g. U+0301 combining acute accent) so an
// accented operation name still slugifies to plain ASCII — a raw combining-
// character range would say the same thing but trips Biome's
// noMisleadingCharacterClass; this property escape avoids it.
const COMBINING_MARKS = /\p{Mn}/gu

function slugifyForFilename(value: string): string {
	const slug = value
		.normalize('NFD')
		.replace(COMBINING_MARKS, '')
		.replace(/[^a-zA-Z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.toLowerCase()
	return slug || 'operation'
}

// `main-courante-<opération>-<date>[-filtre].<ext>`. The `-filtre`
// suffix is the CSV's only way to say "this is a partial extract" (unlike the
// XLSX, it has no metadata sheet to carry that), so it's added here for both
// formats to keep their naming convention identical.
export function buildJournalExportFilename(
	operationName: string,
	format: 'csv' | 'xlsx' | 'pdf',
	isFiltered: boolean,
	today: Date,
): string {
	const date = today.toISOString().slice(0, 10)
	const suffix = isFiltered ? '-filtre' : ''
	return `main-courante-${slugifyForFilename(operationName)}-${date}${suffix}.${format}`
}

// The XLSX "Export" sheet's "période" row: the Filtrer menu's own from/to when
// set, `allLabel` when the export carries no date bound at all.
export function describeExportPeriod(
	from: Date | null,
	to: Date | null,
	allLabel: string,
	language: string,
): string {
	if (!from && !to) return allLabel
	const fromText = from ? from.toLocaleDateString(language) : '…'
	const toText = to ? to.toLocaleDateString(language) : '…'
	return `${fromText} → ${toText}`
}

// The XLSX "Export" sheet's "filtres appliqués" row: every non-neutral axis of
// the Filtrer menu plus the free-text search, joined for a quick glance. `t`
// follows the same "pass the translator in" convention as
// `resolveAssetStatusLabel` (apps/command/src/lib/asset-status-label.ts) rather
// than importing react-i18next here, so this stays a plain unit-testable
// function. `t('...noneLabel')` when nothing narrows the view — an unfiltered
// export is exactly as legitimate as a filtered one, but the sheet
// must say so plainly rather than showing an empty cell.
export function describeAppliedFilters(
	filterState: JournalFilterState,
	query: string,
	t: (key: string) => string,
	language: string,
): string {
	const parts: string[] = []
	if (filterState.levels.length > 0) {
		parts.push(`${t('workspace.journal.filter.sections.level')}: ${filterState.levels.join(', ')}`)
	}
	if (filterState.includeNoLevel) parts.push(t('workspace.journal.filter.noLevel'))
	if (filterState.kinds.length > 0) {
		parts.push(
			`${t('workspace.journal.filter.sections.nature')}: ${filterState.kinds
				.map((kind) => t(`workspace.journal.kind.${kind}`))
				.join(', ')}`,
		)
	}
	if (filterState.targetTypes.length > 0) {
		parts.push(
			`${t('workspace.journal.filter.sections.target')}: ${filterState.targetTypes
				.map((targetType) => t(`workspace.journal.targetType.${targetType}`))
				.join(', ')}`,
		)
	}
	if (filterState.includeNoTarget) parts.push(t('workspace.journal.filter.noTarget'))
	if (filterState.from || filterState.to) {
		const from = filterState.from ? filterState.from.toLocaleString(language) : '…'
		const to = filterState.to ? filterState.to.toLocaleString(language) : '…'
		parts.push(`${t('workspace.journal.filter.sections.period')}: ${from} → ${to}`)
	}
	const trimmed = query.trim()
	if (trimmed) parts.push(`« ${trimmed} »`)

	return parts.length > 0 ? parts.join(' · ') : t('workspace.journal.export.metaFiltersNone')
}
