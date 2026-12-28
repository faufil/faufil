import { type MdNode, eachParent, jsxFlow, jsxText } from './mdast'

// Deux encadrés écrits comme ceux de Docusaurus, autour d'une liste ordinaire :
//
//   :::cartes                       :::reperes[Qui est prévenu, et quand]
//   - **Lever** Ferme l'Alerte.     - **Tout de suite** Les Responsables d'alerte.
//   :::                             :::
//
// `cartes` : de petites cartes côte à côte. `reperes` : deux colonnes, terme et explication.
// Le gras de tête de chaque élément est le titre ou le terme.

const CALLOUTS: Record<string, string> = { cartes: 'DocCards', reperes: 'DocTerms' }

/** Sépare le gras de tête du reste, pour que le thème range chacun dans sa colonne. */
function splitItem(item: MdNode): MdNode {
	const [first, ...others] = item.children ?? []
	const [strong, ...rest] = first?.type === 'paragraph' ? (first.children ?? []) : []
	if (strong?.type !== 'strong') return item
	if (rest[0]?.type === 'text') rest[0] = { ...rest[0], value: rest[0].value?.trimStart() }
	const text = jsxText('span', { className: 'doc-item-text' }, rest)
	return { ...item, children: [{ ...first, children: [strong, text] }, ...others] }
}

function callout(node: MdNode, file: string): MdNode {
	const name = CALLOUTS[node.name ?? '']
	const children = node.children ?? []
	const label = children.find((c) => c.type === 'paragraph' && c.data?.directiveLabel)
	const content = children.filter((c) => c !== label)
	if (content.length !== 1 || content[0].type !== 'list') {
		throw new Error(`${file} : l'encadré :::${node.name} doit contenir une liste, et rien d'autre`)
	}
	const list = { ...content[0], children: (content[0].children ?? []).map(splitItem) }
	const title = label
		? jsxFlow('div', { className: 'doc-callout-title' }, label.children)
		: undefined
	return jsxFlow(name, {}, title ? [title, list] : [list])
}

/** Remplace `:::cartes` et `:::reperes` par `<DocCards>` et `<DocTerms>`. */
export function transformCallouts(tree: MdNode, file: string): void {
	eachParent(tree, (parent) => {
		parent.children = (parent.children ?? []).map((child) =>
			child.type === 'containerDirective' && CALLOUTS[child.name ?? '']
				? callout(child, file)
				: child,
		)
	})
}
