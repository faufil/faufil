import type { LayerSpecification } from 'maplibre-gl'

// The slice of a MapLibre map syncTerrain touches, with a style's layer stack.
export function fakeTerrainMap(baseLayers: LayerSpecification[] = []) {
	const sources = new Map<string, { tiles?: string[] }>()
	const layers: { id: string; before?: string }[] = baseLayers.map(({ id }) => ({ id }))
	let terrain: { source: string; exaggeration?: number } | null = null
	const map = {
		getSource: (id: string) => sources.get(id),
		addSource: (id: string, source: { tiles?: string[] }) => {
			sources.set(id, source)
		},
		removeSource: (id: string) => {
			sources.delete(id)
		},
		getLayer: (id: string) => layers.find((layer) => layer.id === id),
		addLayer: (layer: { id: string }, before?: string) => {
			const at = before ? layers.findIndex((l) => l.id === before) : layers.length
			layers.splice(at, 0, { id: layer.id, before })
		},
		removeLayer: (id: string) => {
			layers.splice(
				layers.findIndex((layer) => layer.id === id),
				1,
			)
		},
		getTerrain: () => terrain,
		setTerrain: (next: typeof terrain) => {
			terrain = next
		},
		getStyle: () => ({ layers: baseLayers }),
	}
	return {
		map,
		sources,
		layerIds: () => layers.map((layer) => layer.id),
		terrain: () => terrain,
	}
}
