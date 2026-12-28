import { describe, expect, it } from 'vitest'
import type { MdNode } from '../src/remark/mdast'
import { transformQuestions } from '../src/remark/questions'

// Pages de questions : Dépannage et FAQ, chaque question en bloc repliable.

const text = (value: string): MdNode => ({ type: 'text', value })
const para = (value: string): MdNode => ({ type: 'paragraph', children: [text(value)] })
const heading = (depth: number, value: string): MdNode => ({
	type: 'heading',
	depth,
	children: [text(value)],
})
const root = (...children: MdNode[]): MdNode => ({ type: 'root', children })
const attr = (node: MdNode | undefined, name: string) =>
	node?.attributes?.find((a) => a.name === name)?.value

describe('questions repliables', () => {
	it('chaque titre de niveau 2 devient un bloc, avec ce qui le suit, sous l’ancre du titre', () => {
		const tree = root(
			heading(1, 'Dépannage'),
			para('Intro.'),
			heading(2, 'Ma position ne remonte pas'),
			para('Vérifier l’autorisation.'),
			para('Et la batterie.'),
			heading(2, 'Je ne reçois pas le lien magique ?'),
			para('Les spams.'),
		)
		transformQuestions(tree, 2)
		const [, intro, block] = tree.children ?? []
		expect(intro.type).toBe('paragraph')
		expect(block.name).toBe('DocProblems')
		const [first, second] = block.children ?? []
		expect(attr(first, 'summary')).toBe('Ma position ne remonte pas')
		expect(attr(first, 'id')).toBe('ma-position-ne-remonte-pas')
		expect(first.children).toHaveLength(2)
		// Même ancre que Docusaurus : l'espace avant le « ? » laisse un tiret.
		expect(attr(second, 'id')).toBe('je-ne-reçois-pas-le-lien-magique-')
	})

	it('niveau 3 : les titres de niveau 2 restent des intertitres, l’ancre anglaise est gardée', () => {
		const tree = root(
			heading(2, 'Account {#compte}'),
			heading(3, 'One account per organization? {#faut-il-un-compte-par-organisation-}'),
			para('No.'),
			heading(2, 'Data'),
			para('Hors question.'),
		)
		transformQuestions(tree, 3)
		expect(tree.children?.map((n) => n.name ?? n.type)).toEqual([
			'heading',
			'DocProblems',
			'heading',
			'paragraph',
		])
		const question = tree.children?.[1].children?.[0]
		expect(attr(question, 'summary')).toBe('One account per organization?')
		expect(attr(question, 'id')).toBe('faut-il-un-compte-par-organisation-')
	})

	it('deux titres identiques prennent le suffixe -1, comme Docusaurus', () => {
		const tree = root(heading(2, 'Même'), para('a'), heading(2, 'Même'), para('b'))
		transformQuestions(tree, 2)
		const ids = tree.children?.[0].children?.map((n) => attr(n, 'id'))
		expect(ids).toEqual(['même', 'même-1'])
	})

	it('sans « questions » dans l’en-tête, la page ne change pas', () => {
		const tree = root(heading(2, 'Titre'), para('texte'))
		const before = JSON.stringify(tree)
		transformQuestions(tree, undefined)
		transformQuestions(tree, true)
		expect(JSON.stringify(tree)).toBe(before)
	})
})
