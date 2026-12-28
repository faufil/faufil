import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { directiveFromMarkdown } from 'mdast-util-directive'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { directive } from 'micromark-extension-directive'
import { describe, expect, it } from 'vitest'
import { EN_DIR, FR_DIR, visiblePages } from '../scripts/heading-ids'
import { pastillesAt } from '../src/pastille-places'
import { PASTILLES } from '../src/pastilles'
import { type MdNode, textOf } from '../src/remark/mdast'
import pageModel from '../src/remark/page-model'

// La pastille « Auto-hébergement » dans le texte : `:pastille[…]` lu comme le fait la
// construction du site, puis passé dans le modèle de page.

const parse = (source: string) =>
	fromMarkdown(source, {
		extensions: [directive()],
		mdastExtensions: [directiveFromMarkdown()],
	}) as unknown as MdNode

function build(source: string, frontMatter: Record<string, unknown> = {}): MdNode {
	const tree = parse(source)
	pageModel({ staticDir: '/nulle-part' })(tree, { path: 'page.md', data: { frontMatter } })
	return tree
}

const attr = (node: MdNode | undefined, name: string) =>
	node?.attributes?.find((a) => a.name === name)?.value

function find(node: MdNode, test: (n: MdNode) => boolean): MdNode | undefined {
	if (test(node)) return node
	for (const child of node.children ?? []) {
		const found = find(child, test)
		if (found) return found
	}
	return undefined
}

const hProperties = (node: MdNode | undefined) =>
	(node?.data?.hProperties ?? {}) as Record<string, unknown>

describe('pastille dans un titre', () => {
	it('sort du texte du titre, qui garde son ancre, et passe en attribut', () => {
		const tree = build('## Choisir le serveur :pastille[Auto-hébergement]\n\nTexte.\n')
		const [heading] = tree.children ?? []
		expect(textOf(heading)).toBe('Choisir le serveur')
		expect(hProperties(heading)['data-pastille']).toBe('Auto-hébergement')
	})

	it("garde l'ancre écrite à la fin d'un titre anglais", () => {
		const tree = build('## Choose the server :pastille[Auto-hébergement] {#choisir-le-serveur}\n')
		expect(textOf(tree.children?.[0] as MdNode)).toBe('Choose the server {#choisir-le-serveur}')
	})

	it("sur une page par gestes, l'icône, le titre et l'ancre du geste restent justes", () => {
		const source = [
			'## Côté coordination',
			'',
			"### :icone[server] Administrer l'instance :pastille[Auto-hébergement] {#gestionnaire-dinstance}",
			'',
			'Une phrase.',
			'',
			'**Exemple.** Un exemple.',
			'',
		].join('\n')
		const tree = build(source, { gestes: true })
		const heading = find(tree, (n) => n.type === 'heading' && n.depth === 3)
		expect(textOf(heading as MdNode)).toBe("Administrer l'instance")
		expect(hProperties(heading)).toMatchObject({
			id: 'gestionnaire-dinstance',
			'data-pastille': 'Auto-hébergement',
		})
		const link = find(tree, (n) => n.name === 'DocGestureLink')
		expect(attr(link, 'title')).toBe("Administrer l'instance")
	})
})

describe("pastille d'une limite repliée", () => {
	const source = [
		'## Limites et problèmes fréquents',
		'',
		"- **Rien ne sonne quand l'app est fermée.**",
		'  :pastille[Auto-hébergement]{#sur-une-instance-auto-hébergée-rien-ne-sonne-quand-lapp-est-fermée}',
		"  Si le système a arrêté l'app, l'Alerte attend.",
		'',
	].join('\n')

	it("s'affiche à côté du titre, et l'ancre d'avant ouvre toujours le bloc", () => {
		const block = find(build(source), (n) => n.name === 'DocProblem')
		expect(attr(block, 'summary')).toBe("Rien ne sonne quand l'app est fermée")
		expect(attr(block, 'id')).toBe('rien-ne-sonne-quand-lapp-est-fermée')
		expect(attr(block, 'pastille')).toBe('Auto-hébergement')
		expect(attr(block, 'alias')).toBe(
			'sur-une-instance-auto-hébergée-rien-ne-sonne-quand-lapp-est-fermée',
		)
		expect(textOf(block as MdNode).trim()).toBe("Si le système a arrêté l'app, l'Alerte attend.")
	})
})

describe('pastille au début du texte', () => {
	it('devient un élément DocPastille en tête de paragraphe', () => {
		const tree = build(':pastille[Auto-hébergement] Les autres événements ne sonnent pas.\n')
		const [paragraph] = tree.children ?? []
		const [badge, rest] = paragraph.children ?? []
		expect(badge.name).toBe('DocPastille')
		expect(attr(badge, 'value')).toBe('Auto-hébergement')
		expect(rest.value).toBe('Les autres événements ne sonnent pas.')
	})

	it('fait échouer une valeur inconnue', () => {
		expect(() => build(':pastille[Hébergé] Texte.\n')).toThrow(/pastille inconnue « Hébergé »/)
		expect(() => build('## Titre :pastille[Hébergé]\n')).toThrow(/pastille inconnue/)
	})

	it('fait échouer une pastille au milieu d’une phrase', () => {
		expect(() => build('Un texte :pastille[Auto-hébergement] au milieu.\n')).toThrow(
			/au début d'un paragraphe/,
		)
	})
})

describe('la pastille Auto-hébergement', () => {
	it("se place à côté du titre, pas près du fil d'Ariane", () => {
		const values = ['App Terrain', 'Auto-hébergement']
		expect(pastillesAt(values, 'title')).toEqual(['Auto-hébergement'])
		expect(pastillesAt(values, 'bar')).toEqual(['App Terrain'])
		expect(PASTILLES['Auto-hébergement'].note).toBeTruthy()
	})
})

// Une limite ou une puce qui commence encore par la phrase d'avant : la pastille la remplace.
const OLD_START = /^\s*[-*] +(?:\*\*)?(?:Sur une instance auto-hébergée|On a self-hosted instance)/i

describe('pages publiées', () => {
	const files = visiblePages()
		.flatMap((page) => [join(FR_DIR, page), join(EN_DIR, page)])
		.filter((path) => existsSync(path))

	it('aucune limite ni puce ne commence par « Sur une instance auto-hébergée »', () => {
		const offenders = files.flatMap((path) =>
			readFileSync(path, 'utf8')
				.split('\n')
				.map((line, index) => ({ line, where: `${path}:${index + 1}` }))
				.filter(({ line }) => OLD_START.test(line))
				.map(({ where }) => where),
		)
		expect(offenders).toEqual([])
	})

	it('le motif reconnaît les deux langues, en gras ou non', () => {
		expect(OLD_START.test('- **Sur une instance auto-hébergée, rien ne sonne.**')).toBe(true)
		expect(OLD_START.test('- On a self-hosted instance, only messages ring.')).toBe(true)
		expect(OLD_START.test('Sauf sur une instance auto-hébergée, le serveur envoie.')).toBe(false)
	})
})
