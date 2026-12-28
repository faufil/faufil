import { usePluginData } from '@docusaurus/useGlobalData'
import type { SectionMeta } from '../plugins/menu-tree'
import { PLUGIN } from './use-page-meta'

/** Les rubriques du menu qui ont leur page, dans l'ordre du menu. */
export function useSections(): SectionMeta[] {
	const data = usePluginData(PLUGIN) as { sections?: SectionMeta[] } | undefined
	return data?.sections ?? []
}
