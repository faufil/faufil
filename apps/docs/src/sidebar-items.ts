import type { SidebarsConfig } from '@docusaurus/plugin-content-docs'
import { pageIcon } from './page-meta'

// Les entrées du menu (`sidebars.ts`). L'icône d'une page vient de son champ `icon`
// (tests/menu.test.ts).

export type SidebarItemConfig = Extract<SidebarsConfig[string], unknown[]>[number]

export function page(id: string, label?: string): SidebarItemConfig {
	const icon = pageIcon(id)
	return { type: 'doc', id, ...(label ? { label } : {}), customProps: icon ? { icon } : {} }
}

// Chaque rubrique a sa page (`docs/rubriques/`) : son nom dans le menu et dans le fil
// d'Ariane y mène.
export function section(label: string, id: string, items: SidebarItemConfig[]): SidebarItemConfig {
	return {
		type: 'category',
		label,
		link: { type: 'doc', id: `rubriques/${id}` },
		collapsible: true,
		collapsed: true,
		items,
	}
}
