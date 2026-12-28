import { z } from 'zod'

// Same rule as the tile template for the legend image the browser
// fetches directly: https only, bounded length.
export const MAP_LAYER_LEGEND_URL_MAX_LENGTH = 2048
export const INVALID_MAP_LAYER_LEGEND_URL = 'invalid-map-layer-legend-url'

export function isValidMapLayerLegendUrl(url: string): boolean {
	return url.startsWith('https://') && url.length <= MAP_LAYER_LEGEND_URL_MAX_LENGTH
}

// An empty string is the form's "no legend": the routers store it as null.
// Accepted here rather than turned into null by a `.transform()`, which would
// split the schema's input and output types (see the `.default()` note in
// map-layer.ts).
export const mapLayerLegendUrlInputSchema = z
	.string()
	.refine((url) => url === '' || isValidMapLayerLegendUrl(url), {
		message: INVALID_MAP_LAYER_LEGEND_URL,
	})
	.nullable()
	.optional()

// Stored value: null = no legend.
export function normalizeMapLayerLegendUrl(url: string | null | undefined): string | null {
	return url ? url : null
}

// An update leaves an absent `legendUrl` alone and clears an empty one.
export function withNormalizedLegendUrl<T extends { legendUrl?: string | null }>(input: T): T {
	if (input.legendUrl === undefined) return input
	return { ...input, legendUrl: normalizeMapLayerLegendUrl(input.legendUrl) }
}
