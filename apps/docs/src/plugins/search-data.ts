import { readFileSync } from 'node:fs'
import type { LoadedVersion, PropSidebar } from '@docusaurus/plugin-content-docs'
import { toSidebarsProp } from '@docusaurus/plugin-content-docs/lib/props.js'

// Ce que la page de recherche doit savoir des pages de la doc. Elle n'est pas une page
// de la doc : le greffon des docs ne lui donne ni le menu, ni les images des pages.

export type SearchData = {
	/** Le menu de la doc, tel que le thème l'affiche à gauche des pages. */
	sidebar: PropSidebar
	/** La première capture de chaque page (`/img/...`), par adresse : la vignette d'un résultat. */
	images: Record<string, string>
}

/** La première image d'une page, écrite en lien Markdown seul (`[texte](/img/...)`). */
export function firstImage(markdown: string): string | undefined {
	return markdown.match(/\]\((\/img\/[^)\s]+\.(?:webp|png|jpe?g))[)\s]/)?.[1]
}

function readImage(source: string, siteDir: string): string | undefined {
	try {
		return firstImage(readFileSync(source.replace(/^@site/, siteDir), 'utf8'))
	} catch {
		return undefined
	}
}

export function searchData(versions: unknown[], siteDir: string): SearchData {
	const loaded = versions as LoadedVersion[]
	const images: Record<string, string> = {}
	for (const doc of loaded.flatMap((version) => version.docs)) {
		const image = readImage(doc.source, siteDir)
		if (image) images[doc.permalink] = image
	}
	return { sidebar: loaded.flatMap((version) => toSidebarsProp(version).main ?? []), images }
}
