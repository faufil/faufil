import type { StyleSpecification } from 'maplibre-gl'

import type { MapStyleId } from './map-styles'

// « Plan IGN »'s style is served by our API (apps/api/src/map-styles) but its tiles come
// from the IGN: probing the style would always succeed.
const IGN_PLAN_TILE_PROBE_URL = 'https://data.geopf.fr/tms/1.0.0/PLAN.IGN/0/0/0.pbf'

// One request that tells whether a basemap can be reached: its style
// JSON for a vector style, its world tile (z0) for a raster one. Null when there is
// nothing to fetch (a style with no tiled source).
export function basemapProbeUrl(
	styleId: MapStyleId,
	style: string | StyleSpecification,
): string | null {
	if (styleId === 'ign-plan') return IGN_PLAN_TILE_PROBE_URL
	if (typeof style === 'string') return style
	for (const source of Object.values(style.sources)) {
		const template = 'tiles' in source ? source.tiles?.[0] : undefined
		if (template) return template.replace(/\{[xyz]\}/g, '0')
	}
	return null
}

// `no-cors`: the tile hosts do not all send CORS headers, and only an unreachable host
// matters here, which rejects either way.
export async function isBasemapReachable(
	url: string,
	fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
	try {
		await fetchImpl(url, { mode: 'no-cors', cache: 'no-store' })
		return true
	} catch {
		return false
	}
}
