import type { Map as MaplibreMap } from 'maplibre-gl'

// The basemap's own attribution, read off each source's
// *live* instance (`map.getSource(id)`), not the raw style JSON
// (`map.getStyle().sources`): a vector source declared as `{ url: "..." }`
// (OpenFreeMap) carries no inline attribution in that JSON at all — MapLibre
// fetches it from the referenced TileJSON and merges it onto the live Source
// object asynchronously, which is exactly why maplibre-gl's own
// AttributionControl reads it this way too (verified against a real bug: the
// raw-style-JSON version above worked for the raster Calques sources, which
// do inline `attribution`, but silently returned nothing for the vector
// basemap). A raster StyleSpecification (map-styles-raster.ts) inlines its
// attribution directly, so this covers both without duplicating either.
// Deduped since a style can declare the same attribution on more than one
// source.
export function resolveBasemapAttributions(
	map: Pick<MaplibreMap, 'getStyle' | 'getSource'> | undefined,
): string[] {
	const sourceIds = map ? Object.keys(map.getStyle()?.sources ?? {}) : []
	const attributions = new Set<string>()
	for (const id of sourceIds) {
		const attribution = map?.getSource(id)?.attribution
		if (attribution) attributions.add(attribution)
	}
	return [...attributions]
}

// "l'attribution en bas de carte suit le fond ET les calques
// actifs", basemap first, joined with the design's own middle dot. Built by
// hand rather than handed to maplibre-gl's `AttributionControl` via
// `customAttribution`: that control joins with `" | "`, puts
// `customAttribution` *before* the auto-collected part (the opposite of
// "fond puis calques"), and de-duplicates by substring match — none of which
// this ticket's design asks for, and the reverse of what the design shows.
export function buildCombinedAttribution(
	basemapAttributions: string[],
	activeLayerAttributions: string[],
): string {
	return [...basemapAttributions, ...activeLayerAttributions].join(' · ')
}
