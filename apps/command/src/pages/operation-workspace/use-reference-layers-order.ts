import type { Map as MapLibreMap } from 'maplibre-gl'
import { useEffect } from 'react'
import { useMap } from 'react-map-gl/maplibre'

// The lowest operational layer (map-source-layers.tsx): every reference raster
// sits just under it, so under the Zones, the Objets and the Calque settings veil, even
// when switched on after those were mounted.
export const REFERENCE_LAYERS_ANCHOR = 'zones-fill-layer'

// Keeps the reference rasters `rasterIds` (catalog order) right under the anchor.
// Not a `beforeId`: a <Layer> re-adds itself on every style rebuild with the
// props it last had, and MapLibre refuses a layer added before a missing one.
// Moving layers already drawn never fails; `styledata` covers a raster drawn
// later and a basemap switch.
export function useReferenceLayersOrder(rasterIds: string[]): void {
	const { current: map } = useMap()
	const ids = rasterIds.join('\n')

	useEffect(() => {
		const mapInstance = map?.getMap()
		if (!mapInstance) return
		const order = () => stackUnderAnchor(mapInstance, ids ? ids.split('\n') : [])
		order()
		mapInstance.on('styledata', order)
		return () => {
			mapInstance.off('styledata', order)
		}
	}, [map, ids])
}

type LayerStack = Pick<MapLibreMap, 'getLayer' | 'getLayersOrder' | 'moveLayer'>

// Puts the drawn rasters right under the anchor, in list order. Moves nothing
// when they already are, so the `styledata` a move fires settles at once.
export function stackUnderAnchor(map: LayerStack, rasterIds: string[]): void {
	if (!map.getLayer(REFERENCE_LAYERS_ANCHOR)) return
	const drawn = rasterIds.filter((id) => map.getLayer(id))
	const stack = map.getLayersOrder()
	const at = stack.indexOf(REFERENCE_LAYERS_ANCHOR)
	const current = stack.slice(at - drawn.length, at)
	if (drawn.every((id, index) => current[index] === id)) return
	for (const id of drawn) map.moveLayer(id, REFERENCE_LAYERS_ANCHOR)
}
