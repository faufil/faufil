import { type MdNode, jsxFlow, textOf } from './mdast'

// Le texte d'une carte de geste (`gestures.ts`) : l'icône devant le titre, puis le texte, où
// `:::details` devient « Plus de détails » et annonce ses titres ####. Un titre #### hors de
// `:::details` fait échouer : un sujet à part a sa carte, en ###, sinon le sommaire de la page
// ne peut pas le montrer.

const EXAMPLE = /^(Exemple|Example)\s*\.?$/
export const EXPLICIT_ID = /\s*\{#([^}]+)\}\s*$/

export const headingText = (node: MdNode) => textOf(node).replace(EXPLICIT_ID, '').trim()

/** Ajoute une classe et, si donné, l'identifiant du nœud HTML produit. */
export function setProps(node: MdNode, props: { className?: string; id?: string }): void {
	const data = node.data ?? {}
	const current = (data.hProperties ?? {}) as Record<string, unknown>
	node.data = { ...data, hProperties: { ...current, ...props } }
}

/** « Plus de détails », et la liste de ses titres #### (`topics`, en JSON) s'il en a. */
function detailsBlock(details: MdNode): MdNode {
	const content = (details.children ?? []).filter((c) => !c.data?.directiveLabel)
	const titles = content.filter((c) => c.type === 'heading' && c.depth === 4).map(headingText)
	return jsxFlow(
		'DocDetails',
		{ topics: titles.length ? JSON.stringify(titles) : undefined },
		content,
	)
}

/** `:::details` en bloc repliable, et le paragraphe « Exemple. » repéré pour le thème. */
function cardNode(node: MdNode, file: string): MdNode {
	if (node.type === 'containerDirective' && node.name === 'details') return detailsBlock(node)
	if (node.type === 'heading' && node.depth === 4) {
		const fix = 'en faire un geste ### avec son :icone[…], en gardant son ancre'
		throw new Error(
			`${file} : « ${headingText(node)} » est un titre #### hors de :::details ; ${fix}`,
		)
	}
	const [first] = node.children ?? []
	if (node.type === 'paragraph' && first?.type === 'strong' && EXAMPLE.test(textOf(first).trim())) {
		setProps(node, { className: 'doc-gesture__example' })
	}
	return node
}

/** Le texte d'une carte : l'icône et le titre, puis le reste. */
export function cardText(heading: MdNode, icon: string, rest: MdNode[], file: string): MdNode {
	const head = jsxFlow('div', { className: 'doc-gesture__head' }, [
		jsxFlow('DocGestureIcon', { name: icon }),
		heading,
	])
	return jsxFlow('div', { className: 'doc-gesture__text' }, [
		head,
		...rest.map((node) => cardNode(node, file)),
	])
}
