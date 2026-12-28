import type { LoadContext, Plugin } from '@docusaurus/types'
import { parsePastilles } from '../pastilles'
import { type LoadedDoc, type SidebarItem, labels, sectionsOf, tones } from './menu-tree'
import { searchData } from './search-data'

// L'en-tête de chaque page (icône, rubrique, description, pastilles), que le greffon des
// docs ne donne qu'à la page elle-même, publié pour toutes par adresse (`usePageMeta`), avec les
// rubriques du menu (`useSections`) et ce que la recherche doit savoir (`searchData`).

export const PAGE_META_PLUGIN = 'faufil-page-meta'

export type PageMeta = {
	title: string
	/** Le nom de la page dans le menu, traduit, quand il diffère du titre (cartes). */
	label?: string
	icon?: string
	description?: string
	pastilles: string[]
	tone: string
}

type DocsContent = {
	loadedVersions: { docs: LoadedDoc[]; sidebars: Record<string, SidebarItem[]> }[]
}

export function pageMetaByPermalink(
	docs: LoadedDoc[],
	menu: SidebarItem[] = [],
): Record<string, PageMeta> {
	const toneOf = tones()
	const labelOf = labels(menu)
	const pages: Record<string, PageMeta> = {}
	for (const doc of docs) {
		const { icon, description, pastilles } = doc.frontMatter
		pages[doc.permalink] = {
			title: doc.title,
			label: labelOf.get(doc.id),
			icon: typeof icon === 'string' ? icon : undefined,
			description: typeof description === 'string' ? description : undefined,
			pastilles: parsePastilles(pastilles, doc.id),
			tone: toneOf.get(doc.id) ?? 'primary',
		}
	}
	return pages
}

export default function pageMetaPlugin(context: LoadContext): Plugin {
	return {
		name: PAGE_META_PLUGIN,
		async allContentLoaded({ allContent, actions }) {
			const docs = allContent['docusaurus-plugin-content-docs']?.default as DocsContent | undefined
			const versions = docs?.loadedVersions ?? []
			const all = versions.flatMap((version) => version.docs)
			const menu = versions.flatMap((version) => version.sidebars.main ?? [])
			const more = { sections: sectionsOf(all), ...searchData(versions, context.siteDir) }
			actions.setGlobalData({ pages: pageMetaByPermalink(all, menu), ...more })
		},
	}
}
