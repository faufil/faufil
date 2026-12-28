import { checkPastille } from '../pastilles'
import { type MdNode, eachParent, textOf } from './mdast'

// Une pastille dans le texte, `:pastille[Auto-hébergement]`, valeurs de src/pastilles.ts :
//
//   ## Choisir le serveur :pastille[Auto-hébergement]      → à côté du titre de section
//   - **Rien ne sonne…** :pastille[Auto-hébergement] Si…   → à côté du titre d'une limite repliée
//   :pastille[Auto-hébergement] Les autres événements…     → au début d'un paragraphe ou d'une puce
//
// Dans un titre, elle sort du texte avant que Docusaurus en tire l'ancre et « Dans cette page » :
// elle passe en attribut `data-pastille`, que le thème affiche. `{#ancre}` sur la pastille d'une
// limite garde l'ancre d'avant, quand le titre de la limite a été raccourci.

export type TextPastille = { value: string; alias?: string }

const isPastille = (node: MdNode | undefined) =>
	node?.type === 'textDirective' && node.name === 'pastille'

function readPastille(node: MdNode, where: string): TextPastille {
	const value = checkPastille(textOf(node).trim(), where)
	const alias = (node.attributes as unknown as Record<string, string> | undefined)?.id
	return alias ? { value, alias } : { value }
}

const isBlankText = (node: MdNode | undefined) => node?.type === 'text' && !node.value?.trim()

/** Retire la pastille `index` d'une suite de nœuds de texte, sans laisser d'espace en trop. */
function removePastille(children: MdNode[], index: number): void {
	children.splice(index, 1)
	const before = children[index - 1]
	const after = children[index]
	if (before?.type === 'text') before.value = before.value?.trimEnd()
	if (after?.type === 'text') {
		const rest = after.value?.trimStart() ?? ''
		after.value = before ? ` ${rest}` : rest
	}
	if (before && isBlankText(before)) children.splice(index - 1, 1)
}

/** Les pastilles des titres, en attribut `data-pastille`. À faire avant tout calcul d'ancre. */
export function transformHeadingPastilles(tree: MdNode, where: string): void {
	eachParent(tree, (node) => {
		if (node.type !== 'heading') return
		const children = node.children ?? []
		const index = children.findIndex(isPastille)
		if (index === -1) return
		const pastille = readPastille(children[index], where)
		if (pastille.alias) throw new Error(`${where} : une pastille de titre ne prend pas d'ancre`)
		removePastille(children, index)
		if (children.some(isPastille)) throw new Error(`${where} : une seule pastille par titre`)
		const data = node.data ?? {}
		const props = (data.hProperties ?? {}) as Record<string, unknown>
		node.data = { ...data, hProperties: { ...props, 'data-pastille': pastille.value } }
	})
}

/**
 * La pastille qui suit le gras d'une limite (`rest`, ce qui suit le gras dans le paragraphe),
 * retirée de `rest`. Rien si `rest` ne commence pas par une pastille.
 */
export function takeLeadingPastille(rest: MdNode[], where: string): TextPastille | undefined {
	const index = isBlankText(rest[0]) ? 1 : 0
	if (!isPastille(rest[index])) return undefined
	const pastille = readPastille(rest[index], where)
	rest.splice(0, index + 1)
	if (rest[0]?.type === 'text') rest[0] = { ...rest[0], value: ` ${rest[0].value?.trimStart()}` }
	return pastille
}

/** Les autres pastilles : au début d'un paragraphe seulement, en `<DocPastille>`. */
export function transformInlinePastilles(tree: MdNode, where: string): void {
	eachParent(tree, (node) => {
		const children = node.children ?? []
		children.forEach((child, index) => {
			if (!isPastille(child)) return
			if (node.type !== 'paragraph' || index !== 0) {
				throw new Error(
					`${where} : une pastille se met à la fin d'un titre, après le gras d'une limite ou au début d'un paragraphe`,
				)
			}
			const pastille = readPastille(child, where)
			if (pastille.alias)
				throw new Error(`${where} : seule la pastille d'une limite prend une ancre`)
			const next = children[1]
			if (next?.type === 'text') next.value = next.value?.trimStart()
			children[0] = {
				type: 'mdxJsxTextElement',
				name: 'DocPastille',
				attributes: [{ type: 'mdxJsxAttribute', name: 'value', value: pastille.value }],
				children: [],
			}
		})
	})
}
