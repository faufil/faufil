import sidebars from '../sidebars'

// Le menu de `sidebars.ts`, lu par les tests du menu et des pages de rubrique.

export type Item = {
	type?: string
	id?: string
	label?: string
	link?: { id?: string }
	items?: Item[]
	customProps?: { icon?: string }
}

export const MAIN = sidebars.main as Item[]

/** Les rubriques du menu. */
export const SECTIONS = MAIN.filter((item) => item.type === 'category')

/** Les entrées du menu qui sont des pages, rubriques dépliées. */
export function docItems(items: Item[] = MAIN): Item[] {
	return items.flatMap((item) => (item.type === 'category' ? docItems(item.items ?? []) : [item]))
}

/** Les ids des pages de rubrique, qui sont le lien de leur rubrique. */
export const SECTION_PAGES = SECTIONS.flatMap((item) => item.link?.id ?? [])
