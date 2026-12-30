import { type Item, MAIN } from './menu-items'

/** Les entrées du menu qui sont des pages, rubriques dépliées. Un guide rangé dans une
 * rubrique compte pour sa page `index`, qui est son lien. */
function docItems(items: Item[], nested = false): Item[] {
	return items.flatMap((item) => {
		if (item.type !== 'category') return [item]
		const link = nested && item.link?.id ? [{ ...item, id: item.link.id }] : []
		return [...link, ...docItems(item.items ?? [], true)]
	})
}

export const MENU_PAGES = docItems(MAIN)
