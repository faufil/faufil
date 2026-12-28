// « Importer des moyens » : which lines of the preview are ticked, and what
// leaves for assetCopy.createMany. The rules of each line live in @faufil/domain
// (asset-import.ts); here only the ticks the user changed.

import {
	ASSET_IMPORT_MAX_ROWS,
	type AssetImportColumns,
	type AssetImportLine,
	type AssetImportRow,
	guessAssetImportColumns,
	isAssetImportLineSelectable,
} from '@faufil/domain'

// Only « ready » lines start ticked. `flipped` holds the file line numbers whose tick
// the user changed; an error line stays unticked whatever it holds.
export function isLineTicked(line: AssetImportLine, flipped: ReadonlySet<number>): boolean {
	if (!isAssetImportLineSelectable(line)) return false
	return (line.status === 'ready') !== flipped.has(line.line)
}

export function flipLine(flipped: ReadonlySet<number>, line: number): Set<number> {
	const next = new Set(flipped)
	if (!next.delete(line)) next.add(line)
	return next
}

export function rowsToImport(
	lines: readonly AssetImportLine[],
	flipped: ReadonlySet<number>,
): AssetImportRow[] {
	return lines
		.filter(
			(line): line is AssetImportLine & { assetTypeId: string } =>
				isLineTicked(line, flipped) && line.assetTypeId !== null,
		)
		.map(({ name, assetTypeId, teamName }) => ({ name, assetTypeId, teamName }))
}

// The file is read with the title row counted in; without titles, every line is a Moyen.
export const tooManyImportLines = (lines: readonly AssetImportLine[]) =>
	lines.length > ASSET_IMPORT_MAX_ROWS

// The Nom column is always set: the first column when no title matches.
export function initialImportColumns(rows: readonly (readonly string[])[]): AssetImportColumns {
	const guessed = guessAssetImportColumns(rows[0] ?? [])
	return { ...guessed, name: guessed.name ?? 0 }
}

export const columnLetter = (index: number): string => {
	let letters = ''
	for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
		letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters
	}
	return letters
}

// The width of the widest row: a title row can be shorter than the data under it.
export const columnCount = (rows: readonly (readonly string[])[]) =>
	rows.reduce((widest, row) => Math.max(widest, row.length), 0)

// « Nom ; Type ; Équipe » and two example lines, with a BOM so Excel reads the accents.
export function importTemplateCsv(header: readonly string[], examples: readonly string[][]) {
	return `\uFEFF${[header, ...examples].map((row) => row.join(';')).join('\r\n')}\r\n`
}
