import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN_DIR, FR_DIR, visiblePages } from '../scripts/heading-ids'
import { frontMatterField } from '../src/page-meta'
import { parsePastilles } from '../src/pastilles'
import { transformCallouts } from '../src/remark/callouts'
import type { MdNode } from '../src/remark/mdast'
import { slug } from '../src/remark/mdast'
import { transformMedia } from '../src/remark/media'
import pageModel from '../src/remark/page-model'
import { transformProblems } from '../src/remark/problems'
import { appPageProblems } from './page-plan'

// Modèle de page : le greffon remark lit des arbres Markdown déjà analysés. Ces arbres
// sont écrits à la main, comme remark les produit.

const text = (value: string): MdNode => ({ type: 'text', value })
const strong = (value: string): MdNode => ({ type: 'strong', children: [text(value)] })
const para = (...children: MdNode[]): MdNode => ({ type: 'paragraph', children })
const item = (...children: MdNode[]): MdNode => ({
	type: 'listItem',
	children: [para(...children)],
})
const list = (ordered: boolean, ...items: MdNode[]): MdNode => ({
	type: 'list',
	ordered,
	children: items,
})
const heading = (depth: number, value: string): MdNode => ({
	type: 'heading',
	depth,
	children: [text(value)],
})
const link = (url: string, alt: string, title?: string): MdNode => ({
	type: 'link',
	url,
	title: title ?? null,
	children: alt ? [text(alt)] : [],
})
const root = (...children: MdNode[]): MdNode => ({ type: 'root', children })
const attr = (node: MdNode | undefined, name: string) =>
	node?.attributes?.find((a) => a.name === name)?.value

const FILES = new Set([
	'/img/captures/fr/terrain/sos-bandeau.webp',
	'/img/captures/fr/coordination/carte.webp',
	'/videos/app-coordination/sos.mp4',
	'/videos/app-coordination/sos.jpg',
	'/videos/app-terrain/sans-affiche.mp4',
])
const exists = (path: string) => FILES.has(path)

describe('images et vidéos en Markdown simple', () => {
	it('un lien seul vers une image devient une image encadrée, avec sa légende', () => {
		const tree = root(
			para(
				link('/img/captures/fr/terrain/sos-bandeau.webp', 'Le bandeau SOS', 'Il reste affiché.'),
			),
		)
		transformMedia(tree, exists)
		const [media] = tree.children ?? []
		expect(media.name).toBe('DocMedia')
		expect(attr(media, 'kind')).toBe('image')
		expect(attr(media, 'alt')).toBe('Le bandeau SOS')
		expect(attr(media, 'caption')).toBe('Il reste affiché.')
	})

	it('le dossier donne le cadre : terrain et app-terrain dans un téléphone, le reste dans un écran', () => {
		const tree = root(
			para(link('/img/captures/fr/terrain/sos-bandeau.webp', 'a')),
			para(link('/img/captures/fr/coordination/carte.webp', 'b')),
		)
		transformMedia(tree, exists)
		expect(tree.children?.map((n) => attr(n, 'frame'))).toEqual(['phone', 'screen'])
	})

	it('une vidéo porte son affiche du même nom en .jpg', () => {
		const tree = root(para(link('/videos/app-coordination/sos.mp4', 'Un SOS arrive')))
		transformMedia(tree, exists)
		expect(attr(tree.children?.[0], 'poster')).toBe('/videos/app-coordination/sos.jpg')
	})

	it('refuse une image ou une vidéo absente, une vidéo sans affiche, un texte vide', () => {
		const run =
			(url: string, alt = 'texte') =>
			() =>
				transformMedia(root(para(link(url, alt))), exists)
		expect(run('/img/captures/fr/terrain/absente.webp')).toThrow(/introuvable/)
		expect(run('/videos/app-coordination/absente.mp4')).toThrow(/introuvable/)
		expect(run('/videos/app-terrain/sans-affiche.mp4')).toThrow(/affiche/)
		expect(run('/img/captures/fr/terrain/sos-bandeau.webp', '')).toThrow(/description/)
	})

	it('le greffon nomme la page fautive', () => {
		const tree = root(para(link('/img/absente.webp', 'a')))
		expect(() =>
			pageModel({ staticDir: join(__dirname, '..', 'static') })(tree, { path: 'sos.md' }),
		).toThrow(/^sos\.md : média introuvable/)
	})

	it('laisse les liens ordinaires, et un lien vers une image au milieu d’une phrase', () => {
		const tree = root(
			para(link('/securite/sos', 'SOS')),
			para(text('Voir '), link('/img/captures/fr/terrain/sos-bandeau.webp', 'la capture')),
		)
		const before = JSON.stringify(tree)
		transformMedia(tree, exists)
		expect(JSON.stringify(tree)).toBe(before)
	})

	it('range une capture de téléphone juste après une liste numérotée à côté d’elle', () => {
		const steps = list(true, item(text('un')))
		const tree = root(steps, para(link('/img/captures/fr/terrain/sos-bandeau.webp', 'a')))
		transformMedia(tree, exists)
		expect(tree.children).toHaveLength(1)
		expect(attr(tree.children?.[0], 'className')).toBe('doc-steps-media')
		expect(tree.children?.[0].children?.[0]).toBe(steps)
	})

	it('pas pour une capture d’écran, ni après une liste à puces', () => {
		const tree = root(
			list(true, item(text('un'))),
			para(link('/img/captures/fr/coordination/carte.webp', 'a')),
			list(false, item(text('deux'))),
			para(link('/img/captures/fr/terrain/sos-bandeau.webp', 'b')),
		)
		transformMedia(tree, exists)
		expect(tree.children).toHaveLength(4)
	})
})

describe('« Limites et problèmes fréquents »', () => {
	it('un élément qui commence par du gras devient un bloc repliable, le premier ouvert', () => {
		const tree = root(
			heading(2, 'Limites et problèmes fréquents'),
			list(
				false,
				item(strong('Le bouton n’apparaît pas.'), text(' Le SOS est désactivé.')),
				item(strong('« SOS non envoyé ».'), text(' Relâché trop tôt.')),
			),
		)
		transformProblems(tree)
		const [, block] = tree.children ?? []
		expect(block.name).toBe('DocProblems')
		const [first, second] = block.children ?? []
		expect(attr(first, 'summary')).toBe('Le bouton n’apparaît pas')
		expect(first.attributes?.some((a) => a.name === 'open')).toBe(true)
		expect(second.attributes?.some((a) => a.name === 'open')).toBe(false)
		expect(attr(second, 'id')).toBe('sos-non-envoyé')
		expect(first.children?.[0].children?.[0].value).toBe('Le SOS est désactivé.')
	})

	it('un élément sans gras reste une puce, à sa place', () => {
		const tree = root(
			heading(2, 'Limits and common problems {#limites-et-problèmes-fréquents}'),
			list(
				false,
				item(strong('A.'), text(' a')),
				item(text('sans gras')),
				item(strong('B.'), text(' b')),
			),
		)
		transformProblems(tree)
		expect(tree.children?.slice(1).map((n) => n.name ?? n.type)).toEqual([
			'DocProblems',
			'list',
			'DocProblems',
		])
	})

	it('ne touche pas aux listes des autres sections', () => {
		const tree = root(heading(2, 'Côté terrain'), list(false, item(strong('A.'), text(' a'))))
		transformProblems(tree)
		expect(tree.children?.[1].type).toBe('list')
	})

	it('des ancres sans signe ni tiret en trop', () => {
		expect(slug('Le bandeau reste sur « SOS en attente de réseau »')).toBe(
			'le-bandeau-reste-sur-sos-en-attente-de-réseau',
		)
	})
})

describe('encadrés :::cartes et :::reperes', () => {
	const directive = (name: string, ...children: MdNode[]): MdNode => ({
		type: 'containerDirective',
		name,
		children,
	})

	it('deviennent DocCards et DocTerms, le gras séparé du reste', () => {
		const tree = root(
			directive('cartes', list(false, item(strong('Lever'), text(' Ferme l’Alerte.')))),
			directive(
				'reperes',
				{ ...para(text('Qui est prévenu')), data: { directiveLabel: true } },
				list(false, item(strong('Tout de suite'), text(' Les Responsables.'))),
			),
		)
		transformCallouts(tree, 'sos.md')
		const [cards, terms] = tree.children ?? []
		expect(cards.name).toBe('DocCards')
		const line = cards.children?.[0].children?.[0].children?.[0].children ?? []
		expect(line.map((n) => n.type)).toEqual(['strong', 'mdxJsxTextElement'])
		expect(line[1].children?.[0].value).toBe('Ferme l’Alerte.')
		expect(terms.name).toBe('DocTerms')
		expect(attr(terms.children?.[0], 'className')).toBe('doc-callout-title')
	})

	it('refusent un contenu qui n’est pas une liste', () => {
		expect(() => transformCallouts(root(directive('cartes', para(text('x')))), 'sos.md')).toThrow(
			/liste/,
		)
	})

	it('laissent les autres encadrés à Docusaurus', () => {
		const tree = root(directive('note', para(text('x'))))
		transformCallouts(tree, 'sos.md')
		expect(tree.children?.[0].type).toBe('containerDirective')
	})
})

describe('pastilles', () => {
	it('accepte les valeurs connues, refuse les autres', () => {
		expect(parsePastilles(['App Terrain', 'Part au retour du réseau'], 'sos')).toHaveLength(2)
		expect(parsePastilles(undefined, 'sos')).toEqual([])
		expect(() => parsePastilles(['Hors ligne'], 'sos')).toThrow(/pastille inconnue/)
	})

	it.each(visiblePages())('%s : pastilles connues, les mêmes en anglais', (page) => {
		const field = (dir: string) =>
			frontMatterField(readFileSync(join(dir, page), 'utf8'), 'pastilles')
		const raw = field(FR_DIR)
		const values = raw
			?.replace(/^\[|\]$/g, '')
			.split(',')
			.map((v) => v.trim())
		expect(() => parsePastilles(values, page)).not.toThrow()
		expect(field(EN_DIR)).toBe(raw)
	})
})

describe('pages app: true avec le modèle de page', () => {
	const page = (body: string) =>
		`---\napp: true\n---\n# T\n\n## Côté terrain\n\n${body}\n\n## Sans réseau\n\ntexte\n`

	it('accepte images, vidéos et encadrés, refuse toujours le JSX', () => {
		const body = [
			'1. **Maintenez 3 secondes.**\\',
			'   Le téléphone vibre.',
			'',
			'[Le bandeau SOS](/img/captures/fr/terrain/sos-bandeau.webp "Il reste affiché.")',
			'',
			':::reperes[Qui est prévenu]',
			'- **Tout de suite** Les Responsables.',
			':::',
			'',
			':::cartes',
			'- **Lever** Ferme l’Alerte.',
			':::',
		].join('\n')
		expect(appPageProblems(page(body))).toEqual([])
		expect(appPageProblems(page('<DocMedia src="/img/a.webp" />'))).toHaveLength(1)
	})
})
