import type { LayerSpecification } from 'maplibre-gl'
import { vi } from 'vitest'

type FakeLayer = { id: string; before?: string; paint?: unknown }

// The slice of a MapLibre map syncTerrain touches, with a style's layer stack. Like MapLibre,
// `setTerrain` builds a new terrain each time, and `map.terrain` is the live one it draws.
export function fakeTerrainMap(baseLayers: LayerSpecification[] = [], zoom = 13) {
	const sources = new Map<string, { tiles?: string[] }>()
	const layers: FakeLayer[] = baseLayers.map(({ id }) => ({ id }))
	let terrain: { source: string; exaggeration?: number } | null = null
	const map = {
		zoom,
		terrain: null as { exaggeration: number } | null,
		getZoom: () => map.zoom,
		triggerRepaint: vi.fn(),
		getSource: (id: string) => sources.get(id),
		addSource: (id: string, source: { tiles?: string[] }) => sources.set(id, source),
		removeSource: (id: string) => sources.delete(id),
		getLayer: (id: string) => layers.find((layer) => layer.id === id),
		addLayer: (layer: FakeLayer, before?: string) => {
			const at = before ? layers.findIndex((l) => l.id === before) : layers.length
			layers.splice(at, 0, { id: layer.id, before, paint: layer.paint })
		},
		removeLayer: (id: string) => {
			const at = layers.findIndex((layer) => layer.id === id)
			layers.splice(at, 1)
		},
		getTerrain: () => terrain,
		setTerrain: vi.fn((next: typeof terrain) => {
			terrain = next
			map.terrain = next ? { exaggeration: next.exaggeration ?? 1 } : null
		}),
		getStyle: () => ({ layers: baseLayers }),
	}
	const layerIds = () => layers.map((layer) => layer.id)
	return { map, sources, layerIds, terrain: () => terrain }
}
