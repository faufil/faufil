import { useCallback, useMemo } from 'react'
import type { RefObject } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import type { MoyenSearchItem } from './map-search-bar'
import type { AssetRow, LivePosition } from './operation-map-types'

type UseMapSearchBindingsParams = {
	assets: AssetRow[]
	positions: Record<string, LivePosition>
	mapRef: RefObject<MapRef | null>
}

// The three pieces of map state MapSearchBar needs from OperationMap:
// which Moyens are locatable, where the map is currently centred (its geocoder
// bias point), and how to fly the camera to a result. Grouped here purely
// because they're the search bar's own contract, not because they share state
// with each other.
export function useMapSearchBindings({ assets, positions, mapRef }: UseMapSearchBindingsParams) {
	// Located Moyens (an Asset that has a live position) are the only ones the
	// search bar can fly to; the map owns `positions`, so it joins name↔coords here.
	const searchMoyens = useMemo<MoyenSearchItem[]>(
		() =>
			assets.flatMap((asset) => {
				const position = positions[asset.id]
				return position
					? [{ id: asset.id, name: asset.name, lat: position.lat, lon: position.lon }]
					: []
			}),
		[assets, positions],
	)

	// The geocoder bias point — the current map centre, snapshotted by the bar
	// when its debounced term fires. Stable identity: it reads the live ref, no deps.
	const getMapFocus = useCallback(() => {
		const center = mapRef.current?.getCenter()
		return center ? { lat: center.lat, lon: center.lng } : undefined
	}, [mapRef])

	const flyToLocation = useCallback(
		(lat: number, lon: number) => {
			mapRef.current?.flyTo({ center: [lon, lat], zoom: 15, duration: 800 })
		},
		[mapRef],
	)

	return { searchMoyens, getMapFocus, flyToLocation }
}
