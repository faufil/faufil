import { useLocation } from '@docusaurus/router'
import type { PageMeta } from '../plugins/page-meta-plugin'
import { metaOf, usePagesMeta } from './pages-meta'

export { PLUGIN, metaOf, usePagesMeta } from './pages-meta'

/** En-tête d'une page du site (icône, description, pastilles), par son adresse ; la page en cours par défaut. */
export function usePageMeta(permalink?: string): PageMeta | undefined {
	const { pathname } = useLocation()
	return metaOf(usePagesMeta(), permalink ?? pathname)
}
