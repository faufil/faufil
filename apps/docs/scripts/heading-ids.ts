// Parité des titres entre une page française et sa traduction anglaise.
//
// Chaque titre anglais porte l'ancre de son titre français (`## Turn it on {#activer}`) : un
// lien `/carte/poi#activer` marche dans les deux langues, et changer de langue garde l'ancre.
// `node scripts/heading-ids.ts` pose ces ancres sur les pages anglaises dont les titres sont
// au même nombre, niveau par niveau, que la page française.

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

export const FR_DIR = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'docs')
export const EN_DIR = join(FR_DIR, '..', 'i18n', 'en', 'docusaurus-plugin-content-docs', 'current')

export type Heading = { level: number; text: string; id: string | null; line: number }

const HEADING = /^(#{2,6})\s+(.*?)\s*$/
const EXPLICIT_ID = /\s*\{#([^}]+)\}$/

function bodyStart(lines: string[]): number {
	if (lines[0] !== '---') return 0
	const end = lines.indexOf('---', 1)
	return end === -1 ? 0 : end + 1
}

/** Titres de niveau 2 à 6, hors front matter et blocs de code. */
export function headings(source: string): Heading[] {
	const lines = source.split('\n')
	const out: Heading[] = []
	let fenced = false
	for (let i = bodyStart(lines); i < lines.length; i++) {
		if (/^\s*(```|~~~)/.test(lines[i])) fenced = !fenced
		const match = fenced ? null : lines[i].match(HEADING)
		if (!match) continue
		const id = match[2].match(EXPLICIT_ID)
		out.push({
			level: match[1].length,
			text: match[2].replace(EXPLICIT_ID, ''),
			id: id ? id[1] : null,
			line: i,
		})
	}
	return out
}

/** L'ancre que Docusaurus donne à un titre sans ancre explicite (règle de github-slugger). */
export function slug(text: string): string {
	return text
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/:icone\[[^\]]*\]\s*|\s*:pastille\[[^\]]*\]|[`*]/g, '')
		.toLowerCase()
		.replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
		.replace(/ /g, '-')
}

/** Ancres de la page, dans l'ordre, avec le suffixe `-1`, `-2` des doublons. */
export function anchors(list: Heading[]): string[] {
	const seen = new Map<string, number>()
	return list.map((h) => {
		if (h.id) return h.id
		const base = slug(h.text)
		const count = seen.get(base) ?? 0
		seen.set(base, count + 1)
		return count === 0 ? base : `${base}-${count}`
	})
}

function levels(list: Heading[]): string {
	return list.map((h) => h.level).join(',')
}

/** Écarts entre une page française et sa traduction. Liste vide si elles sont en phase. */
export function parityProblems(fr: string, en: string): string[] {
	const frHeadings = headings(fr)
	const enHeadings = headings(en)
	if (levels(frHeadings) !== levels(enHeadings)) {
		return [
			`titres différents : FR ${levels(frHeadings) || 'aucun'}, EN ${levels(enHeadings) || 'aucun'}`,
		]
	}
	const expected = anchors(frHeadings)
	return enHeadings.flatMap((h, i) =>
		h.id === expected[i]
			? []
			: [`« ${h.text} » doit porter {#${expected[i]}}${h.id ? `, pas {#${h.id}}` : ''}`],
	)
}

/** La traduction, chaque titre portant l'ancre de son titre français. `null` si les titres diffèrent. */
export function withFrenchIds(fr: string, en: string): string | null {
	const frHeadings = headings(fr)
	const enHeadings = headings(en)
	if (levels(frHeadings) !== levels(enHeadings)) return null
	const ids = anchors(frHeadings)
	const lines = en.split('\n')
	enHeadings.forEach((h, i) => {
		lines[h.line] = `${'#'.repeat(h.level)} ${h.text} {#${ids[i]}}`
	})
	return lines.join('\n')
}

/** Pages visibles : hors dossiers masqués (`_…`) et notes de version générées. */
export function visiblePages(dir = FR_DIR): string[] {
	const out: string[] = []
	for (const name of readdirSync(dir)) {
		const path = join(dir, name)
		if (name.startsWith('_')) continue
		if (statSync(path).isDirectory()) out.push(...visiblePages(path))
		else if (/\.mdx?$/.test(name) && name !== 'notes-de-version.md')
			out.push(relative(FR_DIR, path))
	}
	return out.sort()
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	for (const page of visiblePages()) {
		const enPath = join(EN_DIR, page)
		if (!existsSync(enPath)) {
			console.log(`sans traduction : ${page}`)
			continue
		}
		const en = readFileSync(enPath, 'utf8')
		const next = withFrenchIds(readFileSync(join(FR_DIR, page), 'utf8'), en)
		if (next === null) console.log(`titres différents, à reprendre à la main : ${page}`)
		else if (next !== en) writeFileSync(enPath, next)
	}
}
