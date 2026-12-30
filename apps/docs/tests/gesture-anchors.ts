// Où mène chaque ancre d'une page par gestes : l'onglet qui l'affiche et la carte, ou le bloc
// « En cas de problème », qui la contient. Les ancres des titres sont celles que Docusaurus
// leur donne (`scripts/heading-ids.ts`) ; celles des problèmes viennent de `problems.ts`.

import { directiveFromMarkdown } from 'mdast-util-directive'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { directive } from 'micromark-extension-directive'
import { anchors, headings } from '../scripts/heading-ids'
import { transformGestures } from '../src/remark/gestures'
import type { MdNode } from '../src/remark/mdast'

export function parseGesturePage(source: string): MdNode {
	return fromMarkdown(source.replace(/^---\n[\s\S]*?\n---\n?/, ''), {
		extensions: [directive()],
		mdastExtensions: [directiveFromMarkdown()],
	}) as unknown as MdNode
}

const attr = (node: MdNode, name: string) => node.attributes?.find((a) => a.name === name)?.value
const idOf = (node: MdNode) => (node.data?.hProperties as { id?: string } | undefined)?.id

function headingNodes(node: MdNode): MdNode[] {
	const own = node.type === 'heading' && (node.depth ?? 0) >= 2 ? [node] : []
	return [...own, ...(node.children ?? []).flatMap(headingNodes)]
}

/** L'ancre d'une carte : celle de son titre de niveau 3. */
function cardAnchor(card: MdNode): string | undefined {
	const title = headingNodes(card).find((h) => h.depth === 3)
	return title ? idOf(title) : undefined
}

function isCard(node: MdNode): boolean {
	return node.name === 'section' && /\bdoc-gesture\b/.test(attr(node, 'className') ?? '')
}

/** L'endroit où mène un nœud : l'onglet, puis la carte ; ou « En cas de problème ». */
function placeOf(node: MdNode, place: string): string {
	let here = place
	if (node.name === 'DocGestureTab') here = attr(node, 'side') ?? place
	if (node.name === 'DocTrouble') here = 'problème'
	if (isCard(node)) here = `${here} › ${cardAnchor(node)}`
	return here
}

/** Note les ancres que porte le nœud : celle d'un problème et son alias, ou celle d'un titre. */
function record(node: MdNode, here: string, out: Record<string, string>): void {
	if (node.name === 'DocProblem') {
		const id = attr(node, 'id') ?? ''
		out[id] = `problème › ${id}`
		const alias = attr(node, 'alias')
		if (alias) out[alias] = `problème › ${id}`
	}
	const anchor = node.type === 'heading' ? (node.data?.anchor as string | undefined) : undefined
	if (anchor) out[idOf(node) ?? anchor] = here
}

/**
 * Pour chaque ancre : `coordination › créer-les-moyens` (onglet › carte), `coordination` (un
 * titre d'onglet), `problème › sans-réseau-1` (un bloc de « En cas de problème »), `page`.
 */
export function anchorPlaces(source: string, file = 'page.md'): Record<string, string> {
	const tree = parseGesturePage(source)
	const ids = anchors(headings(source))
	const nodes = headingNodes(tree)
	if (nodes.length !== ids.length) throw new Error(`${file} : titres lus différemment`)
	nodes.forEach((node, i) => {
		node.data = { ...node.data, anchor: ids[i] }
	})
	transformGestures(tree, file)
	const out: Record<string, string> = {}
	const walk = (node: MdNode, place: string) => {
		const here = placeOf(node, place)
		record(node, here, out)
		for (const child of node.children ?? []) walk(child, here)
	}
	walk(tree, 'page')
	return out
}
