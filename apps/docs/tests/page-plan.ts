// Règles de plan (plans dans `src/page-plans.ts`) et des pages `app: true`.

import { PLAN } from '../src/page-plans'

export { FEATURE_DIRS, PLAN, PLAN_EN } from '../src/page-plans'

type Block = { text: string; fenced: boolean }

function frontMatter(source: string): { header: string; body: string } {
	const match = source.match(/^---\n([\s\S]*?)\n---\n?/)
	return match
		? { header: match[1], body: source.slice(match[0].length) }
		: { header: '', body: source }
}

export function isAppPage(source: string): boolean {
	return /^app:\s*true\s*$/m.test(frontMatter(source).header)
}

function lines(body: string): Block[] {
	let fenced = false
	return body.split('\n').map((text) => {
		if (/^\s*(```|~~~)/.test(text)) {
			fenced = !fenced
			return { text, fenced: true }
		}
		return { text, fenced }
	})
}

function headingText(line: string): string {
	return line
		.slice(3)
		.replace(/\s*\{#[^}]+\}\s*$/, '')
		.trim()
}

/** Titres de niveau 2 de la page, hors blocs de code. */
export function level2Headings(source: string): string[] {
	return lines(frontMatter(source).body)
		.filter((l) => !l.fenced && /^## /.test(l.text))
		.map((l) => headingText(l.text))
}

/** Problèmes de plan : titre hors plan, ou titres dans le désordre. Liste vide si la page est bonne. */
export function planProblems(source: string, plan: readonly string[] = PLAN): string[] {
	const problems: string[] = []
	let last = -1
	for (const heading of level2Headings(source)) {
		const index = plan.indexOf(heading)
		if (index === -1) {
			problems.push(`titre hors plan : « ${heading} »`)
		} else if (index < last) {
			problems.push(`titre dans le désordre : « ${heading} »`)
		} else {
			last = index
		}
	}
	return problems
}

/** Problèmes d'une page `app: true` : JSX, import, ou tableau sous « Côté terrain » (`plan[3]`). */
export function appPageProblems(source: string, plan: readonly string[] = PLAN): string[] {
	const problems: string[] = []
	const all = lines(frontMatter(source).body)
	let inTerrain = false
	for (const { text, fenced } of all) {
		if (fenced) continue
		if (/^## /.test(text)) inTerrain = headingText(text) === plan[3]
		if (/^\s*(import|export)\s/.test(text)) problems.push(`import ou export : ${text.trim()}`)
		else if (/<\/?[A-Za-z][\w.-]*(\s[^>]*)?\/?>/.test(text.replace(/`[^`]*`/g, ''))) {
			problems.push(`JSX ou HTML : ${text.trim()}`)
		}
		if (inTerrain && /^\s*\|.*\|\s*$/.test(text))
			problems.push(`tableau sous « ${plan[3]} » : ${text.trim()}`)
	}
	return problems
}
