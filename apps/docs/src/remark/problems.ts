import { PLAN, PLAN_EN } from '../page-plans'
import { type MdNode, jsxFlow, slug, textOf } from './mdast'
import { takeLeadingPastille } from './pastilles'

// « Limites et problèmes fréquents » : chaque élément de liste qui commence par du gras
// devient un bloc repliable, le premier ouvert. Le gras est le titre du bloc, le reste son
// contenu. Un élément sans gras reste une puce. Une pastille juste après le gras
// (`:pastille[Auto-hébergement]`) s'affiche à côté du titre du bloc.

const LIMITS = new Set<string>([PLAN[5], PLAN_EN[5]])

/** Texte d'un titre, sans l'ancre explicite `{#…}` des pages anglaises. */
const headingText = (node: MdNode) =>
	textOf(node)
		.replace(/\s*\{#[^}]+\}\s*$/, '')
		.trim()

/** Gras de tête d'un élément de liste, et ce qui le suit dans le même paragraphe. */
function leadingStrong(item: MdNode): { title: MdNode; rest: MdNode[] } | undefined {
	const [first] = item.children ?? []
	const [strong, ...rest] = first?.type === 'paragraph' ? (first.children ?? []) : []
	return strong?.type === 'strong' ? { title: strong, rest } : undefined
}

function problem(item: MdNode, ids: Set<string>, open: boolean, where: string): MdNode {
	const lead = leadingStrong(item)
	if (!lead) throw new Error('élément sans gras')
	const rest = lead.rest.slice()
	const pastille = takeLeadingPastille(rest, where)
	const summary = textOf(lead.title).trim().replace(/[.:]$/, '').trim()
	let id = slug(summary)
	for (let n = 1; ids.has(id); n++) id = `${slug(summary)}-${n}`
	ids.add(id)
	const [first, ...others] = item.children ?? []
	if (rest[0]?.type === 'text') rest[0] = { ...rest[0], value: rest[0].value?.trimStart() }
	const body = rest.some((n) => textOf(n).trim())
		? [{ ...first, children: rest }, ...others]
		: others
	const attributes = {
		summary,
		id,
		open: open || undefined,
		pastille: pastille?.value,
		alias: pastille?.alias,
	}
	return jsxFlow('DocProblem', attributes, body)
}

/** Une liste découpée : les éléments en gras en blocs repliables, les autres en puces. */
type ListState = { first: boolean; where: string }

function splitList(list: MdNode, ids: Set<string>, state: ListState): MdNode[] {
	const out: MdNode[] = []
	for (const item of list.children ?? []) {
		const last = out.at(-1)
		if (leadingStrong(item)) {
			const block = problem(item, ids, state.first, state.where)
			state.first = false
			if (last?.name === 'DocProblems') last.children?.push(block)
			else out.push(jsxFlow('DocProblems', {}, [block]))
		} else if (last?.type === 'list') {
			last.children?.push(item)
		} else {
			out.push({ ...list, children: [item] })
		}
	}
	return out
}

/** Transforme les listes non numérotées de « Limites… », ou des sections `titles`. */
export function transformProblems(
	tree: MdNode,
	{ titles = LIMITS, where = 'page' }: { titles?: Set<string>; where?: string } = {},
): void {
	const ids = new Set<string>()
	const state = { first: true, where }
	let inLimits = false
	tree.children = (tree.children ?? []).flatMap((node) => {
		if (node.type === 'heading' && (node.depth ?? 0) <= 2) inLimits = titles.has(headingText(node))
		return inLimits && node.type === 'list' && !node.ordered ? splitList(node, ids, state) : [node]
	})
}
