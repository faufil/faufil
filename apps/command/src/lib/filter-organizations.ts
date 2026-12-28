import type { OrganizationTier } from '@faufil/domain'

type Filterable = { name: string; tag: string; tier: OrganizationTier }

// Lower-case, no accents: « secours » finds « Secours du Val », « sdis » the tag SDIS.
const fold = (value: string) =>
	value
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()

// The Organisations list's search (name or tag) and Palier chip. The counts
// follow the search, so each chip says how many rows it would show.
export function filterOrganizations<Row extends Filterable>(
	rows: readonly Row[],
	search: string,
	tier: OrganizationTier | undefined,
) {
	const needle = fold(search.trim())
	const matching = rows.filter(
		(row) => !needle || fold(row.name).includes(needle) || fold(row.tag).includes(needle),
	)
	const counts = { TRIAL: 0, FREE: 0, PAID: 0 }
	for (const row of matching) counts[row.tier] += 1
	return {
		rows: tier ? matching.filter((row) => row.tier === tier) : matching,
		total: matching.length,
		counts,
	}
}
