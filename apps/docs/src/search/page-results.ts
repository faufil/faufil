// Les résultats de la recherche regroupés par page. Le greffon
// `@easyops-cn/docusaurus-search-local` rend un résultat par titre, intertitre ou paragraphe
// trouvé : « sos » en donnait 53 pour une quarantaine de pages. Ici, une page = un résultat,
// à la place de son premier résultat dans la liste du greffon, avec un extrait et les sections
// trouvées en raccourcis.

import { PLAN, PLAN_EN } from '../page-plans'

/** Les cinq index du greffon, dans son ordre (`shared/interfaces`). */
export const DocType = { Title: 0, Heading: 1, Description: 2, Keywords: 3, Content: 4 } as const

/** Un document de l'index : `t` le texte, `u` l'adresse, `h` l'ancre, `s` le titre de section,
 * `b` le fil d'Ariane (rubrique du menu), `p` le document titre de sa page. */
export type IndexDoc = {
	i: number
	t: string
	u: string
	h?: string
	s?: string
	b?: string[]
	p?: number
}

/** Un résultat tel que le greffon le rend (`searchByWorker`). */
export type RawResult = {
	document: IndexDoc
	type: number
	page?: IndexDoc | false
	tokens: string[]
	metadata: Record<string, Record<string, { position?: [number, number][] }>>
}

export type Shortcut = { label: string; to: string }

export type PageResult = {
	url: string
	title: string
	/** La rubrique du menu, quand l'index la connaît. */
	section?: string
	/** Le premier paragraphe ou la description trouvés, pour l'extrait. */
	excerpt?: RawResult
	shortcuts: Shortcut[]
	tokens: string[]
}

const MAX_SHORTCUTS = 3

/** Les titres du plan de page qui ne disent rien du sujet : pas de raccourci vers eux. */
const GENERIC = new Set<string>([PLAN[0], PLAN[2], PLAN[3], PLAN_EN[0], PLAN_EN[2], PLAN_EN[3]])

function titleOf(result: RawResult): string {
	if (result.type === DocType.Title) return result.document.t
	if (result.page) return result.page.t
	return result.document.s ?? ''
}

function shortcutOf(result: RawResult, pageTitle: string): Shortcut | undefined {
	const { document, type } = result
	if (!document.h) return undefined
	const label =
		type === DocType.Heading ? document.t : type === DocType.Content ? document.s : undefined
	if (!label || label === pageTitle || GENERIC.has(label)) return undefined
	return { label, to: document.u + document.h }
}

function newPage(result: RawResult): PageResult {
	const titleDoc = result.type === DocType.Title ? result.document : result.page || undefined
	return {
		url: result.document.u,
		title: titleOf(result),
		section: titleDoc?.b?.at(-1),
		shortcuts: [],
		tokens: result.tokens,
	}
}

/** Ajoute à sa page ce qu'un résultat apporte : rubrique, extrait, raccourci. */
function addTo(page: PageResult, result: RawResult) {
	if (!page.section && result.page) page.section = result.page.b?.at(-1)
	if (!page.excerpt && (result.type === DocType.Content || result.type === DocType.Description)) {
		page.excerpt = result
	}
	const shortcut = shortcutOf(result, page.title)
	if (!shortcut || page.shortcuts.length >= MAX_SHORTCUTS) return
	if (!page.shortcuts.some((s) => s.to === shortcut.to)) page.shortcuts.push(shortcut)
}

/** Une page par résultat, dans l'ordre où la page apparaît d'abord dans la liste du greffon ;
 * celles dont le titre ou les mots-clés (`motsCles`) répondent passent devant les autres. */
export function groupByPage(results: RawResult[]): PageResult[] {
	const pages = new Map<string, PageResult>()
	const named = new Set<string>()
	for (const result of results) {
		const url = result.document.u
		const page = pages.get(url) ?? newPage(result)
		pages.set(url, page)
		if (result.type === DocType.Title || result.type === DocType.Keywords) named.add(url)
		addTo(page, result)
	}
	// Array.from : la doc compile `[...iterateur]` en `[].concat(iterateur)`, faux pour une Map.
	const all = Array.from(pages.values())
	return [...all.filter((p) => named.has(p.url)), ...all.filter((p) => !named.has(p.url))]
}
