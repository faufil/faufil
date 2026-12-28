import type { OperationPerimeter } from '@faufil/domain'
import type { StyleSpecification } from '@maplibre/maplibre-react-native'

import { ignPlanStyleUrl } from './ign-plan-style'
import type { MapStyleId } from './map-styles'
import { estimateTileCount } from './offline-map-pack'

// The style a Carte hors ligne packs, and the one the map draws from it
// without network: `createPack` only takes a style URL, so never a raster basemap (null).
// Same URL as online, except « Plan IGN » and its zoom-14 variant.
export function packableStyleUrl(
	mapStyles: Record<MapStyleId, string | StyleSpecification>,
	styleId: MapStyleId,
	apiUrl: string,
): string | null {
	if (styleId === 'ign-plan') return ignPlanStyleUrl(apiUrl, 'offline')
	const style = mapStyles[styleId]
	return typeof style === 'string' ? style : null
}

// The IGN serves « Plan IGN » for free, rate-limited (429 beyond
// `ratelimit-limit: 400`), and may block abusive use. A Carte hors ligne of it stays
// below this estimate (about 1 Go at the measured 31 to 99 Ko per tile), the other
// basemaps keep OFFLINE_PACK_TILE_COUNT_LIMIT.
export const IGN_PLAN_PACK_TILE_LIMIT = 20_000

export function exceedsPackLimit(styleId: MapStyleId, perimeter: OperationPerimeter): boolean {
	return styleId === 'ign-plan' && estimateTileCount(perimeter) > IGN_PLAN_PACK_TILE_LIMIT
}
