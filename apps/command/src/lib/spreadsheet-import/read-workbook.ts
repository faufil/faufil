// Lecture d'un classeur .xlsx, appelée seulement depuis le Web Worker
// (spreadsheet-worker.ts). `xlsx` vient de l'éditeur (apps/command/vendor), sans les
// failles en lecture de la 0.18.5 de npm (CVE-2023-30533, CVE-2024-22363). Le fichier lu vient
// de l'extérieur : le worker le garde à l'écart de l'app et s'arrête au bout de 10 secondes.

type Xlsx = typeof import('xlsx')

export interface WorkbookContent {
	sheetNames: string[]
	sheet: string
	rows: string[][]
}

// Les valeurs affichées (le texte de la cellule, le résultat d'une formule), jamais
// les formules. La lecture part toujours de A1, pour que le rang d'une ligne soit son
// numéro dans Excel même si la feuille commence plus bas. Aucune ligne n'est coupée
// en route : la limite de lignes se compte ensuite, sans les lignes vides.
export function readWorkbook(XLSX: Xlsx, bytes: ArrayBuffer, sheet?: string): WorkbookContent {
	const workbook = XLSX.read(new Uint8Array(bytes), {
		type: 'array',
		cellFormula: false,
		cellHTML: false,
		cellStyles: false,
		bookVBA: false,
	})
	const sheetNames = [...workbook.SheetNames]
	const name = sheet !== undefined && sheetNames.includes(sheet) ? sheet : sheetNames[0]
	const worksheet = name === undefined ? undefined : workbook.Sheets[name]
	if (name === undefined || worksheet === undefined) return { sheetNames, sheet: '', rows: [] }
	const used = worksheet['!ref']
	if (used === undefined) return { sheetNames, sheet: name, rows: [] }
	const fromA1 = { s: { r: 0, c: 0 }, e: XLSX.utils.decode_range(used).e }
	const table = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
		header: 1,
		range: XLSX.utils.encode_range(fromA1),
		raw: false,
		defval: '',
		blankrows: true,
	})
	return { sheetNames, sheet: name, rows: toTextRows(table) }
}

// Seulement des chaînes, quel que soit ce que la lecture a rendu.
export function toTextRows(table: unknown): string[][] {
	if (!Array.isArray(table)) return []
	return table.map((row) =>
		Array.isArray(row)
			? row.map((cell) => (cell === null || cell === undefined ? '' : String(cell)))
			: [],
	)
}
