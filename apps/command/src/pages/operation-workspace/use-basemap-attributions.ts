import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import { resolveBasemapAttributions } from '@/lib/map-attribution'

// The basemap's own attribution(s), read off the live
// style rather than hand-maintained per mapStyleId (map-attribution.ts).
// Recomputed on `styledata` (fires after the initial load and after every
// later `setStyle`, i.e. a basemap switch from Réglages — `mapStyleId`
// changing calls `map.setStyle()` on the existing instance rather than
// remounting `<MapLibreMap>`, so `mapLoaded` itself never flips back to
// re-seed this) AND `sourcedata`: a vector source's `attribution`
// (map-attribution.ts) resolves from its TileJSON asynchronously, strictly
// after `styledata` already fired once with it still unset — the same
// two-event precedent maplibre-gl's own AttributionControl uses internally
// for exactly this race.
export function useBasemapAttributions({
	mapRef,
	mapLoaded,
}: {
	mapRef: RefObject<MapRef | null>
	mapLoaded: boolean
}) {
	const [basemapAttributions, setBasemapAttributions] = useState<string[]>([])

	useEffect(() => {
		const map = mapRef.current?.getMap()
		if (!mapLoaded || !map) return
		const updateBasemapAttributions = () => setBasemapAttributions(resolveBasemapAttributions(map))
		updateBasemapAttributions()
		map.on('styledata', updateBasemapAttributions)
		map.on('sourcedata', updateBasemapAttributions)
		return () => {
			map.off('styledata', updateBasemapAttributions)
			map.off('sourcedata', updateBasemapAttributions)
		}
	}, [mapLoaded, mapRef])

	return basemapAttributions
}
