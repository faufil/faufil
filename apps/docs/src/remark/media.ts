import { type MdNode, eachParent, jsxFlow, textOf } from './mdast'

// Images et vidéos en Markdown simple : un paragraphe qui ne contient qu'un lien vers
// `/img/…` ou `/videos/…` devient une image encadrée ou un lecteur vidéo.
//
//   [Le bandeau SOS sur la carte](/img/captures/fr/terrain/sos-bandeau.webp "Le bandeau reste affiché.")
//
// Le texte entre crochets décrit le média, le texte entre guillemets est la légende. Un dossier
// `terrain` ou `app-terrain` met le média dans un téléphone, tout autre dans un cadre d'écran.

const MEDIA_URL = /^\/(img|videos)\/.+\.(webp|png|jpe?g|svg|mp4)$/
const PHONE_DIRS = new Set(['terrain', 'app-terrain'])

export type MediaCheck = (publicPath: string) => boolean

export type Media = {
	kind: 'image' | 'video'
	src: string
	alt: string
	caption?: string
	frame: 'phone' | 'screen'
	poster?: string
}

/** Le lien seul d'un paragraphe, s'il pointe vers un média. */
export function mediaLink(node: MdNode): MdNode | undefined {
	if (node.type !== 'paragraph') return undefined
	const children = (node.children ?? []).filter((c) => !(c.type === 'text' && !c.value?.trim()))
	const [link] = children
	return children.length === 1 && link.type === 'link' && MEDIA_URL.test(link.url ?? '')
		? link
		: undefined
}

/** Lit un lien vers un média. Lève une erreur si le fichier, son affiche ou sa description manque. */
export function readMedia(link: MdNode, exists: MediaCheck): Media {
	const src = link.url ?? ''
	const alt = textOf(link).trim()
	if (!alt) throw new Error(`média sans description entre crochets : ${src}`)
	if (!exists(src)) throw new Error(`média introuvable dans static/ : ${src}`)
	const frame = src.split('/').some((dir) => PHONE_DIRS.has(dir)) ? 'phone' : 'screen'
	const caption = link.title?.trim() || undefined
	if (!src.endsWith('.mp4')) return { kind: 'image', src, alt, caption, frame }
	const poster = src.replace(/\.mp4$/, '.jpg')
	if (!exists(poster)) throw new Error(`vidéo sans affiche ${poster} dans static/`)
	return { kind: 'video', src, alt, caption, frame, poster }
}

export function mediaNode(media: Media): MdNode {
	return jsxFlow('DocMedia', { ...media })
}

const isPhoneMedia = (node: MdNode | undefined) =>
	node?.type === 'mdxJsxFlowElement' &&
	node.name === 'DocMedia' &&
	node.attributes?.some((a) => a.name === 'frame' && a.value === 'phone')

/**
 * Remplace chaque lien seul vers un média par `<DocMedia>`. Une capture de téléphone juste après
 * une liste numérotée se range avec elle dans `<div className="doc-steps-media">` : à droite de
 * la liste sur ordinateur, en dessous sur téléphone.
 */
export function transformMedia(tree: MdNode, exists: MediaCheck): void {
	eachParent(tree, (parent) => {
		const children = parent.children ?? []
		parent.children = children.map((child) => {
			const link = mediaLink(child)
			return link ? mediaNode(readMedia(link, exists)) : child
		})
	})
	eachParent(tree, (parent) => {
		if (parent.data?.stepsMedia) return
		const out: MdNode[] = []
		const children = parent.children ?? []
		for (let i = 0; i < children.length; i++) {
			const child = children[i]
			if (child.type === 'list' && child.ordered && isPhoneMedia(children[i + 1])) {
				const pair = jsxFlow('div', { className: 'doc-steps-media' }, [child, children[i + 1]])
				out.push({ ...pair, data: { stepsMedia: true } })
				i++
			} else {
				out.push(child)
			}
		}
		parent.children = out
	})
}
