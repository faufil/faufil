import { describe, expect, it } from 'vitest'
import { transformGestures } from '../src/remark/gestures'
import type { MdNode } from '../src/remark/mdast'
import pageModel from '../src/remark/page-model'

// Pages par gestes : le greffon lit des arbres Markdown déjà analysés, écrits ici à la
// main comme remark les produit.

const text = (value: string): MdNode => ({ type: 'text', value })
const strong = (value: string): MdNode => ({ type: 'strong', children: [text(value)] })
const para = (...children: MdNode[]): MdNode => ({ type: 'paragraph', children })
const heading = (depth: number, ...children: MdNode[]): MdNode => ({
	type: 'heading',
	depth,
	children,
})
const icon = (name: string): MdNode => ({
	type: 'textDirective',
	name: 'icone',
	children: [text(name)],
})
const gesture = (name: string, title: string) => heading(3, icon(name), text(` ${title}`))
const image = (url: string) => para({ type: 'link', url, title: null, children: [text('Capture')] })
const steps = (...items: string[]): MdNode => ({
	type: 'list',
	ordered: true,
	children: items.map((value) => ({ type: 'listItem', children: [para(text(value))] })),
})
const details = (...children: MdNode[]): MdNode => ({
	type: 'containerDirective',
	name: 'details',
	children,
})
const group = (title: string): MdNode => ({
	type: 'leafDirective',
	name: 'groupe',
	children: [text(title)],
})
const root = (...children: MdNode[]): MdNode => ({ type: 'root', children })
const attr = (node: MdNode | undefined, name: string) =>
	node?.attributes?.find((a) => a.name === name)?.value
const props = (node: MdNode | undefined) => node?.data?.hProperties as Record<string, string>
const find = (node: MdNode, name: string): MdNode[] => [
	...(node.name === name ? [node] : []),
	...(node.children ?? []).flatMap((c) => find(c, name)),
]

const CAPTURE = '/img/captures/fr/coordination/creer-un-moyen.webp'

function page(): MdNode {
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

describe('pages par gestes', () => {
	it('range « Côté coordination » et « Côté terrain » dans deux onglets, à leur place', () => {
		const tree = page()
		transformGestures(tree, 'page.md')
		const names = tree.children?.map((n) => n.name ?? n.type)
		expect(names).toEqual(['heading', 'heading', 'paragraph', 'DocGestures', 'DocTrouble'])
		const tabs = tree.children?.[3].children ?? []
		expect(tabs.map((t) => [attr(t, 'side'), attr(t, 'anchor')])).toEqual([
			['coordination', 'côté-coordination'],
			['terrain', 'côté-terrain'],
		])
	})

	it('garde « À quoi ça sert » pour les lecteurs d’écran, sans l’afficher', () => {
		const tree = page()
		transformGestures(tree, 'page.md')
		expect(props(tree.children?.[1]).className).toBe('sr-only')
	})

	it('fait de chaque titre de niveau 3 une carte, et la liste des gestes en tête de l’onglet', () => {
		const tree = page()
		transformGestures(tree, 'page.md')
		const [coordination] = find(tree, 'DocGestureTab')
		const links = find(coordination, 'DocGestureLink')
		expect(links.map((l) => [attr(l, 'href'), attr(l, 'icon'), attr(l, 'title')])).toEqual([
			['#créer-les-moyens-et-les-équipes', 'plus', 'Créer les Moyens'],
			['#lire-la-liste', 'list', 'Lire la liste'],
		])
		const cards = find(coordination, 'section')
		expect(cards.map((c) => attr(c, 'className'))).toEqual([
			'doc-gesture doc-gesture--media',
			'doc-gesture',
		])
		const title = find(cards[0], 'div')[0].children?.[0]
		expect(props(title).id).toBe('créer-les-moyens-et-les-équipes')
		expect(title?.children?.map((c) => c.value)).toEqual(['Créer les Moyens'])
	})

	it('met l’image à côté du texte ; sans image, pas de cadre vide', () => {
		const tree = page()
		transformGestures(tree, 'page.md')
		const [first, second] = find(tree, 'section')
		const [, media] = first.children ?? []
		expect(attr(media, 'className')).toBe('doc-gesture__media')
		expect(media.children?.[0].children?.[0].url).toBe(CAPTURE)
		expect(second.children).toHaveLength(1)
	})

	it('repère l’exemple, fait de :::details un bloc replié et de ::groupe un intertitre', () => {
		const tree = page()
		transformGestures(tree, 'page.md')
		const [card] = find(tree, 'section')
		const textNodes = card.children?.[0].children ?? []
		expect(textNodes.some((n) => props(n)?.className === 'doc-gesture__example')).toBe(true)
		expect(find(card, 'DocDetails')).toHaveLength(1)
		expect(find(tree, 'DocGestureGroup').map((g) => attr(g, 'title'))).toEqual(['Préparer'])
	})

	it('range Sans réseau et Limites sous « En cas de problème », en blocs repliables', () => {
		const tree = page()
		transformGestures(tree, 'page.md')
		const trouble = tree.children?.at(-1)
		const problems = find(trouble as MdNode, 'DocProblem')
		expect(problems.map((p) => [attr(p, 'summary'), attr(p, 'open')])).toEqual([
			['Pas de réseau', null],
			['Refusé', undefined],
		])
	})

	it('refuse un geste sans icône, ou avec une icône inconnue', () => {
		const without = root(heading(2, text('Côté terrain')), heading(3, text('Voir son Moyen')))
		expect(() => transformGestures(without, 'page.md')).toThrow(/n'a pas d'icône/)
		const unknown = root(heading(2, text('Côté terrain')), gesture('inconnue', 'Voir'))
		expect(() => transformGestures(unknown, 'page.md')).toThrow(/icône inconnue « inconnue »/)
	})

	it('reconnaît le plan anglais et ses ancres françaises', () => {
		const tree = root(
			heading(2, text('Field side {#côté-terrain}')),
			gesture('user', 'See your Asset {#voir-son-affectation}'),
			para(strong('Example.'), text(' Patrouille Valcroissant.')),
		)
		transformGestures(tree, 'page.md')
		const [tab] = find(tree, 'DocGestureTab')
		expect(attr(tab, 'anchor')).toBe('côté-terrain')
		expect(attr(find(tab, 'DocGestureLink')[0], 'href')).toBe('#voir-son-affectation')
	})

	it('ne touche qu’aux pages qui portent « gestes: true »', () => {
		const plugin = pageModel({ staticDir: '/nulle-part' })
		const plain = root(heading(2, text('Côté terrain')), heading(3, text('Voir son Moyen')))
		plugin(plain, { path: 'page.md', data: { frontMatter: {} } })
		expect(plain.children?.map((n) => n.type)).toEqual(['heading', 'heading'])
		const model = root(heading(2, text('Côté terrain')), gesture('user', 'Voir son Moyen'))
		plugin(model, { path: 'page.md', data: { frontMatter: { gestes: true } } })
		expect(model.children?.[0].name).toBe('DocGestures')
	})
})
