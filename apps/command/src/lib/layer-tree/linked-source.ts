// What the map needs to draw a Calque lié's PMTiles: its source layers and the
// zoom range its tiles cover. A file GDAL writes covers 0 to 14, a copied one
// (Arcep: 4 to 11) says its own range in the header. MapLibre overzooms
// a source past its `maxzoom` only if the source declares the real one.
export type LinkedSource = { sourceLayers: string[]; minzoom: number; maxzoom: number }

export function linkedSource(
	metadata: unknown,
	header: { minZoom: number; maxZoom: number },
): LinkedSource {
	const layers = (metadata as { vector_layers?: { id: string }[] } | null)?.vector_layers ?? []
	return {
		sourceLayers: layers.map((entry) => entry.id),
		minzoom: header.minZoom,
		maxzoom: header.maxZoom,
	}
}
