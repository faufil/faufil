import { normalizeSearch } from './moyen-filter'

// The « Envoyer vers un POI » picker: one search field filters both the
// POIs and the « Rejoindre un autre moyen » list by name (case- and accent-insensitive).
// The Moyens being sent are never offered as their own destination.

interface Named {
	id: string
	name: string
}

export interface PickerDestinations<P extends Named, A extends Named> {
	pois: P[]
	assets: A[]
	// Something is typed in the search field.
	searching: boolean
	// Something is typed and neither list has a match: the « no results » line, shown once.
	noMatch: boolean
}

export function filterPickerDestinations<P extends Named, A extends Named>({
	pois,
	assets,
	sentAssetIds,
	search,
}: {
	pois: readonly P[] | undefined
	assets: readonly A[] | undefined
	sentAssetIds: readonly string[]
	search: string
}): PickerDestinations<P, A> {
	const needle = normalizeSearch(search)
	const matches = (item: Named) => normalizeSearch(item.name).includes(needle)
	const shownPois = (pois ?? []).filter(matches)
	const shownAssets = (assets ?? []).filter(
		(asset) => !sentAssetIds.includes(asset.id) && matches(asset),
	)
	const searching = needle !== ''
	return {
		pois: shownPois,
		assets: shownAssets,
		searching,
		noMatch: searching && shownPois.length === 0 && shownAssets.length === 0,
	}
}
