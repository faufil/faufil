import { describe, expect, it } from 'vitest'
import { transformGestures } from '../src/remark/gestures'
import type { MdNode } from '../src/remark/mdast'
import {
	attr,
	details,
	find,
	gesture,
	heading,
	page,
	para,
	root,
	strong,
	text,
} from './mdast-builders'

// Les repères d'une page par gestes : le sommaire des onglets, ce qu'annonce « Plus de
// détails », un sujet par carte, et les blocs de « En cas de problème » repliés.

describe('repères des pages par gestes', () => {
	it('donne le sommaire de chaque onglet, rangé par groupe, puis « En cas de problème »', () => {
		const tree = page()
		transformGestures(tree, 'page.md')
		const [tabs] = find(tree, 'DocGestures')
		expect(JSON.parse(attr(tabs, 'outline') ?? '')).toEqual({
			tabs: [
				{
					side: 'coordination',
					groups: [
						{
							title: 'Préparer',
							items: [
								{ id: 'créer-les-moyens-et-les-équipes', title: 'Créer les Moyens' },
								{ id: 'lire-la-liste', title: 'Lire la liste' },
							],
						},
					],
				},
				{
					side: 'terrain',
					groups: [{ title: '', items: [{ id: 'voir-son-moyen', title: 'Voir son Moyen' }] }],
				},
			],
			trouble: 'en-cas-de-probleme',
		})
		expect(attr(find(tree, 'DocTrouble')[0], 'id')).toBe('en-cas-de-probleme')
	})

	it('fait annoncer à « Plus de détails » ses titres de niveau 4', () => {
		const tree = root(
			heading(2, text('Côté terrain')),
			gesture('user', 'Voir son Moyen'),
			details(
				heading(4, text('Maintenant {#maintenant}')),
				para(text('a')),
				heading(4, text('Trajets')),
			),
			details(para(text('Sans titre.'))),
		)
		transformGestures(tree, 'page.md')
		const [withTitles, without] = find(tree, 'DocDetails')
		expect(JSON.parse(attr(withTitles, 'topics') ?? '')).toEqual(['Maintenant', 'Trajets'])
		expect(attr(without, 'topics')).toBeUndefined()
	})

	it('refuse un titre de niveau 4 hors de « Plus de détails » : il lui faut sa carte', () => {
		const tree = root(
			heading(2, text('Côté terrain')),
			gesture('user', 'Voir son Moyen'),
			heading(4, text('Sur un téléphone')),
		)
		expect(() => transformGestures(tree, 'page.md')).toThrow(
			/« Sur un téléphone » est un titre #### hors de :::details/,
		)
	})

	it('montre six problèmes, et range les autres derrière « Voir les N autres »', () => {
		const list = (from: number, n: number): MdNode => ({
			type: 'list',
			ordered: false,
			children: Array.from({ length: n }, (_, i) => ({
				type: 'listItem',
				children: [para(strong(`Cas ${from + i}.`), text(' Texte.'))],
			})),
		})
		const tree = root(
			heading(2, text('Côté terrain')),
			gesture('user', 'Voir son Moyen'),
			heading(2, text('Sans réseau')),
			list(1, 4),
			heading(2, text('Limites et problèmes fréquents')),
			list(5, 5),
		)
		transformGestures(tree, 'page.md')
		const [trouble] = find(tree, 'DocTrouble')
		const [more] = find(trouble, 'DocTroubleMore')
		expect(attr(more, 'count')).toBe('3')
		const summaries = (node: MdNode) => find(node, 'DocProblem').map((p) => attr(p, 'summary'))
		expect(summaries(more)).toEqual(['Cas 7', 'Cas 8', 'Cas 9'])
		expect(summaries(trouble)).toHaveLength(9)
		const short = page()
		transformGestures(short, 'page.md')
		expect(find(short, 'DocTroubleMore')).toEqual([])
	})
})
