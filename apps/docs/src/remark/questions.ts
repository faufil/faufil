import { slug as headingSlug } from '../../scripts/heading-ids'
import { type MdNode, jsxFlow, textOf } from './mdast'

// Pages de questions : Dépannage et FAQ. Avec `questions: 2` (ou 3) dans l'en-tête,
// chaque titre de ce niveau devient un bloc repliable, avec tout ce qui le suit jusqu'au titre
// suivant de même niveau ou plus haut. Le bloc garde l'ancre du titre : une adresse qui la vise
// l'ouvre, et les liens existants marchent toujours.

const EXPLICIT_ID = /\s*\{#([^}]+)\}\s*$/

function question(heading: MdNode, body: MdNode[], ids: Map<string, number>): MdNode {
	const raw = textOf(heading).trim()
	const explicit = raw.match(EXPLICIT_ID)
	const summary = raw.replace(EXPLICIT_ID, '').trim()
	let id = explicit?.[1]
	if (!id) {
		const base = headingSlug(summary)
		const count = ids.get(base) ?? 0
		ids.set(base, count + 1)
		id = count === 0 ? base : `${base}-${count}`
	}
	return jsxFlow('DocProblem', { summary, id }, body)
}

/** Coupe la page en morceaux : ce qui précède, puis un morceau par titre de niveau `level`. */
function split(nodes: MdNode[], level: number): { heading?: MdNode; body: MdNode[] }[] {
	const parts: { heading?: MdNode; body: MdNode[] }[] = [{ body: [] }]
	for (const node of nodes) {
		const depth = node.type === 'heading' ? (node.depth ?? 0) : 0
		if (depth === level) parts.push({ heading: node, body: [] })
		else if (depth && depth < level) parts.push({ body: [node] })
		else parts[parts.length - 1].body.push(node)
	}
	return parts
}

/** Range chaque titre de niveau `level` (2 ou 3, lu dans l'en-tête) et sa suite en bloc repliable. */
export function transformQuestions(tree: MdNode, level: unknown): void {
	if (level !== 2 && level !== 3) return
	const ids = new Map<string, number>()
	const out: MdNode[] = []
	for (const { heading, body } of split(tree.children ?? [], level)) {
		if (!heading) {
			out.push(...body)
			continue
		}
		const block = question(heading, body, ids)
		const last = out.at(-1)
		if (last?.name === 'DocProblems') last.children?.push(block)
		else out.push(jsxFlow('DocProblems', {}, [block]))
	}
	tree.children = out
}
