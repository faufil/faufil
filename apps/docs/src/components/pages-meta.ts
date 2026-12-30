import { usePluginData } from '@docusaurus/useGlobalData'
import type { PageMeta } from '../plugins/page-meta-plugin'
import { samePage } from './same-page'

export const PLUGIN = 'faufil-page-meta'

/** L'en-tête de chaque page du site, par adresse. */
export function usePagesMeta(): Record<string, PageMeta> {
	const data = usePluginData(PLUGIN) as { pages: Record<string, PageMeta> } | undefined
	return data?.pages ?? {}
}

/** L'en-tête d'une page parmi `pages`, par son adresse. */
export function metaOf(pages: Record<string, PageMeta>, permalink: string): PageMeta | undefined {
	const key = Object.keys(pages).find((p) => samePage(p, permalink))
	return key ? pages[key] : undefined
}
