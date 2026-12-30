import type { MdNode } from '../src/remark/mdast'

// Arbres Markdown écrits à la main comme remark les produit, pour les tests des greffons de
// `src/remark` : une page par gestes complète (`page()`) et de quoi en écrire d'autres.

export const text = (value: string): MdNode => ({ type: 'text', value })
export const strong = (value: string): MdNode => ({ type: 'strong', children: [text(value)] })
export const para = (...children: MdNode[]): MdNode => ({ type: 'paragraph', children })
export const heading = (depth: number, ...children: MdNode[]): MdNode => ({
	type: 'heading',
	depth,
	children,
})
export const icon = (name: string): MdNode => ({
	type: 'textDirective',
	name: 'icone',
	children: [text(name)],
})
export const gesture = (name: string, title: string) => heading(3, icon(name), text(` ${title}`))
export const image = (url: string) =>
	para({ type: 'link', url, title: null, children: [text('Capture')] })
export const steps = (...items: string[]): MdNode => ({
	type: 'list',
	ordered: true,
	children: items.map((value) => ({ type: 'listItem', children: [para(text(value))] })),
})
export const details = (...children: MdNode[]): MdNode => ({
	type: 'containerDirective',
	name: 'details',
	children,
})
export const group = (title: string): MdNode => ({
	type: 'leafDirective',
	name: 'groupe',
	children: [text(title)],
})
export const root = (...children: MdNode[]): MdNode => ({ type: 'root', children })
export const attr = (node: MdNode | undefined, name: string) =>
	node?.attributes?.find((a) => a.name === name)?.value
export const props = (node: MdNode | undefined) => node?.data?.hProperties as Record<string, string>
export const find = (node: MdNode, name: string): MdNode[] => [
	...(node.name === name ? [node] : []),
	...(node.children ?? []).flatMap((c) => find(c, name)),
]

export const CAPTURE = '/img/captures/fr/coordination/creer-un-moyen.webp'

export function page(): MdNode {
	return root(
		heading(1, text('Moyens et équipes')),
		heading(2, text('À quoi ça sert')),
		para(text('Un Moyen est suivi.')),
		heading(2, text('Côté coordination')),
		group('Préparer'),
		gesture('plus', 'Créer les Moyens {#créer-les-moyens-et-les-équipes}'),
		para(text('Un par personne.')),
		steps('Ouvrez Paramètres.', 'Cliquez sur Créer.'),
		image(CAPTURE),
		para(strong('Exemple.'), text(' Patrouille Archiane.')),
		details(para(text('Supprimer une Équipe garde ses Moyens.'))),
		gesture('list', 'Lire la liste'),
		para(text('Une ligne par Moyen.')),
		heading(2, text('Côté terrain')),
		gesture('user', 'Voir son Moyen'),
		heading(2, text('Sans réseau')),
		{
			type: 'list',
			ordered: false,
			children: [
				{ type: 'listItem', children: [para(strong('Pas de réseau.'), text(' Réessayez.'))] },
			],
		},
		heading(2, text('Limites et problèmes fréquents')),
		{
			type: 'list',
			ordered: false,
			children: [{ type: 'listItem', children: [para(strong('Refusé.'), text(' Un Éditeur.'))] }],
		},
	)
}
