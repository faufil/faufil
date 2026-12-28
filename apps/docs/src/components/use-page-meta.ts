import { useLocation } from '@docusaurus/router'
import { usePluginData } from '@docusaurus/useGlobalData'
import type { PageMeta } from '../plugins/page-meta-plugin'
import { samePage } from './same-page'

export const PLUGIN = 'faufil-page-meta'

/** En-tête d'une page du site (icône, description, pastilles), par son adresse ; la page en cours par défaut. */
export function usePageMeta(permalink?: string): PageMeta | undefined {
	const { pathname } = useLocation()
	const data = usePluginData(PLUGIN) as { pages: Record<string, PageMeta> } | undefined
	const pages = data?.pages ?? {}
	const key = Object.keys(pages).find((p) => samePage(p, permalink ?? pathname))
	return key ? pages[key] : undefined
}
