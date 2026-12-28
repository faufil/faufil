// The Coordination panel's filter: status chips plus a free-text
// field. Pure, so the panel (which hides rows) and the map (which fades markers) read
// the same verdict from the same function.

import { type FilterableMoyen, type MoyenNames, namesOf } from './moyen-filter-names'

export type { FilterableMoyen }

export interface MoyenFilter {
	// A Moyen passes when it has ANY of these statuses; an empty set means "no chip active".
	statusIds: ReadonlySet<string>
	query: string
}

export const EMPTY_MOYEN_FILTER: MoyenFilter = { statusIds: new Set(), query: '' }

// Case- and accent-insensitive: « equipe » finds « Équipe ».
export function normalizeSearch(text: string): string {
	return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

export function isMoyenFilterActive(filter: MoyenFilter): boolean {
	return filter.statusIds.size > 0 || normalizeSearch(filter.query) !== ''
}

// The text matches the Moyen's own name, the names of its crew, or the name of its Team;
// also its Type's name when `typeNameById` is given (Paramètres › Moyens). Status
// chips and text combine with AND.
export function excludedMoyenIds({
	assets,
	filter,
	...names
}: {
	assets: FilterableMoyen[]
	filter: MoyenFilter
} & MoyenNames): Set<string> {
	const excluded = new Set<string>()
	if (!isMoyenFilterActive(filter)) return excluded
	const needle = normalizeSearch(filter.query)
	for (const asset of assets) {
		const statusOk =
			filter.statusIds.size === 0 ||
			(asset.statusId !== null && filter.statusIds.has(asset.statusId))
		const textOk =
			needle === '' || namesOf(asset, names).some((h) => normalizeSearch(h).includes(needle))
		if (!statusOk || !textOk) excluded.add(asset.id)
	}
	return excluded
}
