// Lecture ligne à ligne d'une page de fonction pour le modèle par gestes :
// les gestes (titres de niveau 3 sous « Côté coordination » et « Côté terrain ») et les blocs de
// texte visibles, hors « Plus de détails ».

import { PLAN, PLAN_EN } from './page-plan'

export const MAX_WORDS = 40

const SIDES = new Set<string>([PLAN[2], PLAN[3], PLAN_EN[2], PLAN_EN[3]])
const MEDIA = /^\[[^\]]+\]\(\/(img|videos)\/[^)]+\)\s*$/
const EXAMPLE = /^\*\*(Exemple|Example)\.\*\*/

export type Gesture = { title: string; media: boolean; example: boolean }

type Line = { text: string; h2: string; inDetails: boolean }

const headingText = (line: string) =>
	line
		.replace(/^#+\s*/, '')
		.replace(/:icone\[[^\]]*\]\s*/, '')
		.replace(/\s*\{#[^}]+\}\s*$/, '')
		.trim()

export function isGesturePage(source: string): boolean {
	const header = source.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
	return /^gestes:\s*true\s*$/m.test(header)
}

/** Les lignes du corps, hors code, avec leur titre de niveau 2 et leur place dans `:::details`. */
function lines(source: string): Line[] {
	const body = source.replace(/^---\n[\s\S]*?\n---\n?/, '')
	const out: Line[] = []
	const stack: string[] = []
	let fenced = false
	let h2 = ''
	for (const text of body.split('\n')) {
		if (/^\s*(```|~~~)/.test(text)) fenced = !fenced
		if (fenced) continue
		if (/^## /.test(text)) h2 = headingText(text)
		const open = text.match(/^:::(\w+)/)
		if (open) stack.push(open[1])
		else if (/^:::\s*$/.test(text)) stack.pop()
		out.push({ text, h2, inDetails: stack.includes('details') })
	}
	return out
}

/** Les gestes de la page, avec ce qu'ils montrent hors « Plus de détails ». */
export function gestures(source: string): Gesture[] {
	const out: Gesture[] = []
	for (const { text, h2, inDetails } of lines(source)) {
		if (!SIDES.has(h2)) continue
		if (/^### /.test(text)) {
			out.push({ title: headingText(text), media: false, example: false })
			continue
		}
		const current = out.at(-1)
		if (!current || inDetails) continue
		if (MEDIA.test(text)) current.media = true
		if (EXAMPLE.test(text)) current.example = true
	}
	return out
}

const words = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length

/** Les paragraphes et éléments de liste visibles de plus de `MAX_WORDS` mots. */
export function longParagraphs(source: string): string[] {
	const blocks: string[] = []
	let current: string[] = []
	const flush = () => {
		if (current.length) blocks.push(current.join(' '))
		current = []
	}
	for (const { text, inDetails } of lines(source)) {
		const skip = inDetails || /^(#|:::|::\w|\s*\|)/.test(text) || MEDIA.test(text)
		if (skip || !text.trim()) {
			flush()
			continue
		}
		if (/^\s*([-*]|\d+\.)\s/.test(text)) flush()
		current.push(text.trim().replace(/^([-*]|\d+\.)\s+/, ''))
	}
	flush()
	return blocks.filter((block) => words(block) > MAX_WORDS)
}
