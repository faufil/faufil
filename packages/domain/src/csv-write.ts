// Writing a CSV (RFC 4180, UTF-8 with BOM): the one writer for every CSV the apps
// produce, the Operation's zip export and the Journal's export.
// Reading one is csv.ts.

export const CSV_BOM = '\uFEFF'

// A text value starting with = + - @, a tab or a carriage return would be run as a
// formula by a spreadsheet: a leading quote keeps it as text. The one rule for
// every CSV the apps write (the Operation's zip, the Journal's export).
export function csvText(value: string | null): string {
	if (value === null) return ''
	const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
	return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function csvRow(cells: Array<string | number | Date | null>): string {
	const out = cells.map((cell) => {
		if (cell === null) return ''
		if (cell instanceof Date) return cell.toISOString()
		if (typeof cell === 'number') return String(cell)
		return csvText(cell)
	})
	return `${out.join(',')}\r\n`
}
