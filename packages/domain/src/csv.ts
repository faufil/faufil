// Lecture d'un fichier CSV écrit par un tableur, sans dépendance. Pur : les
// octets arrivent du navigateur, les lignes repartent en chaînes de texte.

export type CsvDelimiter = ';' | ',' | '\t'

const DELIMITERS: CsvDelimiter[] = [';', ',', '\t']

// UTF-8, avec ou sans BOM. Un octet invalide en UTF-8 veut dire Windows-1252, ce
// qu'Excel en français écrit par « CSV (séparateur : point-virgule) ».
export function decodeCsvBytes(bytes: Uint8Array): string {
	try {
		return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes)
	} catch {
		return new TextDecoder('windows-1252').decode(bytes)
	}
}

// La première ligne qui contient autre chose que des espaces, sans les guillemets
// et ce qu'ils entourent (un séparateur entre guillemets ne compte pas).
function firstLineOutsideQuotes(text: string): string {
	let line = ''
	let quoted = false
	for (const char of text) {
		if (char === '"') quoted = !quoted
		else if (quoted) continue
		else if (char !== '\n' && char !== '\r') line += char
		else if (line.trim() !== '') break
		else line = ''
	}
	return line
}

// Le séparateur le plus fréquent hors guillemets sur la première ligne non vide ; à
// égalité, l'ordre de DELIMITERS (le point-virgule d'abord, celui d'Excel en français).
export function detectCsvDelimiter(text: string): CsvDelimiter {
	const line = firstLineOutsideQuotes(text)
	const countOf = (delimiter: CsvDelimiter) => line.split(delimiter).length - 1
	let best: CsvDelimiter = ';'
	for (const delimiter of DELIMITERS) {
		if (countOf(delimiter) > countOf(best)) best = delimiter
	}
	return best
}

// Une cellule entre guillemets qui commence à `start` (juste après le guillemet
// ouvrant) : son texte, `""` lu comme un guillemet, et l'indice après le guillemet
// fermant. Ce qui suit le guillemet fermant jusqu'au séparateur reste dans la cellule.
function readQuoted(source: string, start: number): { text: string; next: number } {
	let text = ''
	let i = start
	while (i < source.length) {
		const char = source[i] as string
		if (char !== '"') text += char
		else if (source[i + 1] === '"') {
			text += '"'
			i++
		} else return { text, next: i + 1 }
		i++
	}
	return { text, next: i }
}

// La longueur du saut de ligne à `i` : 2 pour `\r\n`, 1 pour `\n` ou `\r`, 0 sinon.
function lineBreakAt(source: string, i: number): number {
	if (source[i] === '\n') return 1
	if (source[i] !== '\r') return 0
	return source[i + 1] === '\n' ? 2 : 1
}

// RFC 4180 : une cellule entre guillemets peut contenir le séparateur, un retour à la
// ligne et `""` pour un guillemet. Un guillemet au milieu d'une cellule (`Camion 3"5`)
// est un caractère ordinaire, comme dans un tableur. Une ligne vide donne `[]`, pour
// que l'indice de chaque ligne reste son rang dans le fichier. Le dernier saut de
// ligne ne crée rien.
export function parseCsv(text: string, delimiter: CsvDelimiter = detectCsvDelimiter(text)) {
	const source = text.startsWith('\uFEFF') ? text.slice(1) : text
	const rows: string[][] = []
	let row: string[] = []
	let cell = ''
	let touched = false
	const endRow = () => {
		if (touched) row.push(cell)
		rows.push(row.length === 1 && row[0] === '' ? [] : row)
		row = []
		cell = ''
		touched = false
	}
	let i = 0
	while (i < source.length) {
		const lineBreak = lineBreakAt(source, i)
		if (lineBreak > 0) {
			i += lineBreak
			endRow()
			continue
		}
		const char = source[i] as string
		i++
		touched = true
		if (char === delimiter) {
			row.push(cell)
			cell = ''
		} else if (char === '"' && cell === '') {
			const quoted = readQuoted(source, i)
			cell += quoted.text
			i = quoted.next
		} else cell += char
	}
	if (touched) endRow()
	return rows
}

export function isBlankRow(row: readonly string[]): boolean {
	return row.every((cell) => cell.trim() === '')
}
