// The pure client-side "Sur cette opération" matcher behind both apps'
// map search bar. App Terrain's own `lib/map-search-filter.ts` had the generic,
// tested version; App PC's `map-search-filter.ts` reimplemented it as a POI/Moyen-
// specific `matchOperationEntities` (43 l., importing `PoiRow` from `dialogs.tsx` for
// it). Promoted here — kept separate from either app's own React component so the
// rule (name contains the query, case-insensitively, capped) is unit-testable
// without rendering.
//
// The "a POI without coordinates isn't flyable" filter stays App PC-side (a display
// rule of that app, not domain) — its caller narrows to located POIs before calling
// this, same as App Terrain's own `filterPoisWithCoords` already does.

export interface NamedMapEntity {
	id: string
	name: string
	lat: number
	lon: number
}

// Entities whose name contains `query`, case-insensitively, capped at `max`. A
// blank/whitespace query yields nothing (the caller also gates on a minimum length).
export function matchByName<T extends NamedMapEntity>(query: string, items: T[], max: number): T[] {
	const needle = query.trim().toLowerCase()
	if (needle.length === 0) return []
	return items.filter((item) => item.name.toLowerCase().includes(needle)).slice(0, max)
}
