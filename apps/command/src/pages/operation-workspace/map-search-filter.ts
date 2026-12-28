import { type NamedMapEntity, matchByName } from '@faufil/domain'

// The App PC map search bar's own matcher, now a thin composition over
// `@faufil/domain`'s `matchByName` (promoted from App Terrain's own generic version,
// which this file duplicated as a POI/Moyen-specific 43-line `matchOperationEntities`
// until it moved there). Generic over the POI shape rather than `dialogs.tsx`'s `PoiRow` — the
// caller (map-search-bar.tsx) already has that type, this file doesn't need it.
//
// The "a POI without coordinates isn't flyable" filter stays here: it's a display
// rule of this app (what the search bar can offer a flyTo for), not the domain.

export type MoyenSearchItem = NamedMapEntity

export interface OperationEntityMatches<Poi> {
	moyens: MoyenSearchItem[]
	pois: Poi[]
}

type LocatablePoi = { id: string; name: string; lat: number | null; lon: number | null }

// Match Moyens and (located) POIs whose name contains `query`, case-insensitively,
// each list capped at `max`. `query` is the raw input; a blank/whitespace query
// yields no matches (`matchByName` gates on that itself for both lists).
export function matchOperationEntities<Poi extends LocatablePoi>(
	query: string,
	moyens: MoyenSearchItem[],
	pois: Poi[],
	max: number,
): OperationEntityMatches<Poi & { lat: number; lon: number }> {
	const locatedPois = pois.filter(
		(poi): poi is Poi & { lat: number; lon: number } => poi.lat !== null && poi.lon !== null,
	)
	return {
		moyens: matchByName(query, moyens, max),
		pois: matchByName(query, locatedPois, max),
	}
}
