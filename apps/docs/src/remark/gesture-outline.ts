import { type MdNode, jsxFlow, textOf } from './mdast'

// Le sommaire d'une page par gestes, lu dans les onglets déjà rangés par `gestures.ts` : pour
// chaque onglet, ses groupes (`::groupe[…]`) et leurs gestes ; puis « En cas de problème ».
// Il part en JSON dans l'attribut `outline` des onglets ; `src/components/gesture-page.tsx`
// en fait le sommaire à droite et la barre du téléphone.
//
// « En cas de problème » montre ses six premiers blocs ; les autres attendent « Voir les N
// autres » (`DocTroubleMore`).

/** L'ancre de « En cas de problème », la même dans les deux langues. */
export const TROUBLE_ANCHOR = 'en-cas-de-probleme'
/** Les blocs de « En cas de problème » montrés d'emblée. */
export const VISIBLE_PROBLEMS = 6

type Group = { title: string; items: { id: string; title: string }[] }

const attr = (node: MdNode, name: string) => node.attributes?.find((a) => a.name === name)?.value

const isCard = (node: MdNode) =>
	node.name === 'section' && /\bdoc-gesture\b/.test(attr(node, 'className') ?? '')

/** Le titre de niveau 3 d'une carte. */
function cardTitle(node: MdNode): MdNode | undefined {
	if (node.type === 'heading' && node.depth === 3) return node
	for (const child of node.children ?? []) {
		const found = cardTitle(child)
		if (found) return found
	}
	return undefined
}

/** Les groupes d'un onglet, dans l'ordre ; les gestes d'avant le premier groupe n'en ont pas. */
function tabGroups(tab: MdNode): Group[] {
	const groups: Group[] = [{ title: '', items: [] }]
	for (const node of tab.children ?? []) {
		if (node.name === 'DocGestureGroup')
			groups.push({ title: attr(node, 'title') ?? '', items: [] })
		const heading = isCard(node) ? cardTitle(node) : undefined
		const id = (heading?.data?.hProperties as { id?: string } | undefined)?.id
		if (heading && id) groups[groups.length - 1].items.push({ id, title: textOf(heading).trim() })
	}
	return groups.filter((g) => g.items.length)
}

const count = (node: MdNode): number =>
	(node.name === 'DocProblem' ? 1 : 0) + (node.children ?? []).reduce((n, c) => n + count(c), 0)

/** Range les blocs au-delà des premiers dans `DocTroubleMore`, avec leur nombre. */
function foldProblems(trouble: MdNode): void {
	const shown: MdNode[] = []
	const rest: MdNode[] = []
	let seen = 0
	for (const node of trouble.children ?? []) {
		const room = VISIBLE_PROBLEMS - seen
		const problems = node.name === 'DocProblems' ? (node.children ?? []) : []
		if (rest.length || (room <= 0 && problems.length)) rest.push(node)
		else if (problems.length <= room) shown.push(node)
		else {
			shown.push({ ...node, children: problems.slice(0, room) })
			rest.push({ ...node, children: problems.slice(room) })
		}
		seen += problems.length
	}
	const hidden = rest.reduce((n, node) => n + count(node), 0)
	if (hidden)
		trouble.children = [...shown, jsxFlow('DocTroubleMore', { count: String(hidden) }, rest)]
}

/** Pose le sommaire sur les onglets, l'ancre de « En cas de problème », et replie ses blocs. */
export function addOutline(tabs: MdNode, trouble: MdNode): void {
	const hasTrouble = Boolean(trouble.children?.length)
	const outline = {
		tabs: (tabs.children ?? []).map((tab) => ({ side: attr(tab, 'side'), groups: tabGroups(tab) })),
		trouble: hasTrouble ? TROUBLE_ANCHOR : undefined,
	}
	tabs.attributes = jsxFlow('DocGestures', { outline: JSON.stringify(outline) }).attributes
	if (!hasTrouble) return
	trouble.attributes = jsxFlow('DocTrouble', { id: TROUBLE_ANCHOR }).attributes
	foldProblems(trouble)
}
