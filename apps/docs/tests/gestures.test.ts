import { describe, expect, it } from 'vitest'
import { transformGestures } from '../src/remark/gestures'
import type { MdNode } from '../src/remark/mdast'
import pageModel from '../src/remark/page-model'
import {
	CAPTURE,
	attr,
	details,
	find,
	gesture,
	heading,
	icon,
	image,
	page,
	para,
	props,
	root,
	strong,
	text,
} from './mdast-builders'

// Pages par gestes : le greffon lit des arbres Markdown déjà analysés (`mdast-builders.ts`).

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
		const [head] = find(cards[0], 'div')[0].children ?? []
		const [badge, title] = head.children ?? []
		expect([badge.name, attr(badge, 'name')]).toEqual(['DocGestureIcon', 'plus'])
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
