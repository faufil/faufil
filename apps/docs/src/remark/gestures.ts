import { ICONS } from '../icons/lucide'
import { PLAN, PLAN_EN } from '../page-plans'
import { type MdNode, jsxFlow, slug, textOf } from './mdast'
import { mediaLink } from './media'
import { transformProblems } from './problems'

// Pages par gestes (maquette docs/design-refs/1925-refonte-doc, écrans 10
// à 12), pour une page dont l'en-tête porte `gestes: true`. Le Markdown reste simple :
//
//   ## Côté coordination              → un onglet, « À la coordination »
//   ::groupe[Préparer]                → un intertitre entre les cartes
//   ### :icone[plus] Créer les Moyens → une carte, et sa ligne dans la liste des gestes
//   [Capture](/img/…)                 → l'image de la carte, à côté du texte
//   **Exemple.** …                    → l'exemple
//   :::details … :::                  → « Plus de détails », replié
//
// « À quoi ça sert » garde son titre pour les lecteurs d'écran et les ancres, sans l'afficher.
// « Sans réseau » et « Limites et problèmes fréquents » se rangent sous « En cas de problème »,
// chaque élément qui commence par du gras en bloc repliable.

type Side = 'coordination' | 'terrain'

const SIDES: Record<string, Side> = {
	[PLAN[2]]: 'coordination',
	[PLAN_EN[2]]: 'coordination',
	[PLAN[3]]: 'terrain',
	[PLAN_EN[3]]: 'terrain',
}
const PURPOSE = new Set<string>([PLAN[0], PLAN_EN[0]])
const TROUBLE = new Set<string>([PLAN[4], PLAN_EN[4], PLAN[5], PLAN_EN[5]])
const EXAMPLE = /^(Exemple|Example)\s*\.?$/
const EXPLICIT_ID = /\s*\{#([^}]+)\}\s*$/

const headingText = (node: MdNode) => textOf(node).replace(EXPLICIT_ID, '').trim()

/** Ajoute une classe et, si donné, l'identifiant du nœud HTML produit. */
function setProps(node: MdNode, props: { className?: string; id?: string }): void {
	const data = node.data ?? {}
	const current = (data.hProperties ?? {}) as Record<string, unknown>
	node.data = { ...data, hProperties: { ...current, ...props } }
}

/**
 * Fixe l'ancre d'un titre : celle écrite `{#…}`, retirée du texte, sinon celle de son texte.
 * Docusaurus garde un identifiant déjà posé, ce qui permet de faire pointer les liens dessus.
 */
function anchorHeading(heading: MdNode): string {
	const last = heading.children?.at(-1)
	const explicit = last?.type === 'text' ? last.value?.match(EXPLICIT_ID) : null
	if (last && explicit) last.value = last.value?.slice(0, explicit.index)
	const id = explicit?.[1] ?? slug(headingText(heading))
	setProps(heading, { id })
	return id
}

/** Retire `:icone[nom]` d'un titre de geste et rend le nom. */
function takeIcon(heading: MdNode, file: string): string {
	const children = heading.children ?? []
	const index = children.findIndex((c) => c.type === 'textDirective' && c.name === 'icone')
	const title = headingText(heading)
	if (index === -1) throw new Error(`${file} : le geste « ${title} » n'a pas d'icône (:icone[nom])`)
	const icon = textOf(children[index]).trim()
	if (!ICONS[icon]) throw new Error(`${file} : icône inconnue « ${icon} » pour « ${title} »`)
	children.splice(index, 1)
	const next = children[index]
	if (next?.type === 'text') next.value = next.value?.trimStart()
	return icon
}

const isDirective = (node: MdNode, type: string, name: string) =>
	node.type === type && node.name === name

/** `:::details` en bloc repliable, et le paragraphe « Exemple. » repéré pour le thème. */
function cardNode(node: MdNode): MdNode {
	if (isDirective(node, 'containerDirective', 'details')) {
		const content = (node.children ?? []).filter((c) => !c.data?.directiveLabel)
		return jsxFlow('DocDetails', {}, content)
	}
	const [first] = node.children ?? []
	if (node.type === 'paragraph' && first?.type === 'strong' && EXAMPLE.test(textOf(first).trim())) {
		setProps(node, { className: 'doc-gesture__example' })
	}
	return node
}

/** Une carte : le titre et le texte, l'image à côté. Sans image, le texte prend la largeur. */
function gestureCard([heading, ...rest]: MdNode[], file: string): { card: MdNode; link: MdNode } {
	const icon = takeIcon(heading, file)
	const id = anchorHeading(heading)
	const media = rest.find((node) => mediaLink(node))
	const text = jsxFlow('div', { className: 'doc-gesture__text' }, [
		heading,
		...rest.filter((node) => node !== media).map(cardNode),
	])
	const card = media
		? jsxFlow('section', { className: 'doc-gesture doc-gesture--media' }, [
				text,
				jsxFlow('div', { className: 'doc-gesture__media' }, [media]),
			])
		: jsxFlow('section', { className: 'doc-gesture' }, [text])
	return {
		card,
		link: jsxFlow('DocGestureLink', { href: `#${id}`, icon, title: headingText(heading) }),
	}
}

/** Un onglet : son titre de plan, ce qui le précède, la liste des gestes, puis les cartes. */
function gestureTab(heading: MdNode, nodes: MdNode[], side: Side, file: string): MdNode {
	const anchor = anchorHeading(heading)
	setProps(heading, { className: 'doc-gestures__heading' })
	const intro: MdNode[] = []
	const body: MdNode[] = []
	const links: MdNode[] = []
	let card: MdNode[] | undefined
	const flush = () => {
		if (!card) return
		const built = gestureCard(card, file)
		body.push(built.card)
		links.push(built.link)
		card = undefined
	}
	for (const node of nodes) {
		if (node.type === 'heading' && node.depth === 3) {
			flush()
			card = [node]
		} else if (isDirective(node, 'leafDirective', 'groupe')) {
			flush()
			body.push(jsxFlow('DocGestureGroup', { title: textOf(node).trim() }))
		} else if (card) card.push(node)
		else intro.push(node)
	}
	flush()
	const list = jsxFlow('DocGestureList', {}, links)
	return jsxFlow('DocGestureTab', { side, anchor }, [heading, ...intro, list, ...body])
}

type Section = { heading?: MdNode; title: string; nodes: MdNode[] }

/** Le haut de la page, puis une section par titre de niveau 2. */
function sections(children: MdNode[]): Section[] {
	const out: Section[] = [{ title: '', nodes: [] }]
	for (const node of children) {
		if (node.type === 'heading' && node.depth === 2) {
			out.push({ heading: node, title: headingText(node), nodes: [] })
		} else {
			out[out.length - 1].nodes.push(node)
		}
	}
	return out
}

type Placed = { into: 'page' | 'tabs' | 'trouble'; nodes: MdNode[] }

/** Où va une section : dans la page, dans les onglets, ou sous « En cas de problème ». */
function place({ heading, title, nodes }: Section, file: string): Placed {
	if (!heading) return { into: 'page', nodes }
	const side = SIDES[title]
	if (side) return { into: 'tabs', nodes: [gestureTab(heading, nodes, side, file)] }
	if (TROUBLE.has(title) || PURPOSE.has(title)) setProps(heading, { className: 'sr-only' })
	return { into: TROUBLE.has(title) ? 'trouble' : 'page', nodes: [heading, ...nodes] }
}

/** Range une page `gestes: true` : onglets et cartes de gestes, puis « En cas de problème ». */
export function transformGestures(tree: MdNode, file: string): void {
	const out: MdNode[] = []
	const blocks = { tabs: jsxFlow('DocGestures', {}, []), trouble: jsxFlow('DocTrouble', {}, []) }
	for (const section of sections(tree.children ?? [])) {
		const { into, nodes } = place(section, file)
		if (into === 'page') {
			out.push(...nodes)
			continue
		}
		const block = blocks[into]
		if (!block.children?.length) out.push(block)
		block.children?.push(...nodes)
	}
	transformProblems(blocks.trouble, { titles: TROUBLE, where: file })
	tree.children = out
}
