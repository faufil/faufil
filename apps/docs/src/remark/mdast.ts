// Le strict nécessaire de l'arbre Markdown (mdast) pour les greffons de `src/remark`, sans
// dépendre des paquets de types d'unified : la doc n'en a pas.

export type MdNode = {
	type: string
	children?: MdNode[]
	value?: string
	url?: string
	title?: string | null
	name?: string
	depth?: number
	ordered?: boolean | null
	attributes?: JsxAttribute[]
	data?: Record<string, unknown>
}

export type JsxAttribute = { type: 'mdxJsxAttribute'; name: string; value: string | null }

/** Texte brut d'un nœud et de ses enfants. */
export function textOf(node: MdNode): string {
	if (typeof node.value === 'string') return node.value
	return (node.children ?? []).map(textOf).join('')
}

/** Élément JSX de bloc : `<Name attr="…">enfants</Name>`. Un attribut `true` s'écrit sans valeur. */
export function jsxFlow(
	name: string,
	attributes: Record<string, string | true | undefined>,
	children: MdNode[] = [],
): MdNode {
	return { type: 'mdxJsxFlowElement', name, attributes: jsxAttributes(attributes), children }
}

/** Élément JSX dans une ligne de texte. */
export function jsxText(
	name: string,
	attributes: Record<string, string | true | undefined>,
	children: MdNode[],
): MdNode {
	return { type: 'mdxJsxTextElement', name, attributes: jsxAttributes(attributes), children }
}

function jsxAttributes(attributes: Record<string, string | true | undefined>): JsxAttribute[] {
	return Object.entries(attributes)
		.filter((entry): entry is [string, string | true] => entry[1] !== undefined)
		.map(([name, value]) => ({
			type: 'mdxJsxAttribute',
			name,
			value: value === true ? null : value,
		}))
}

/** Appelle `visit` sur chaque nœud qui a des enfants, du haut vers le bas. */
export function eachParent(node: MdNode, visit: (parent: MdNode) => void): void {
	if (!node.children) return
	visit(node)
	for (const child of node.children) eachParent(child, visit)
}

/** Identifiant d'ancre à partir d'un texte, à la manière des titres : minuscules, tirets. */
export function slug(text: string): string {
	return text
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s-]/gu, '')
		.trim()
		.replace(/\s+/g, '-')
}
