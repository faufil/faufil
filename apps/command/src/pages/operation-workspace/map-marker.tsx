import type { Marker as MaplibreMarker } from 'maplibre-gl'
import { createContext, useContext, useEffect, useRef } from 'react'
import type { MarkerProps } from 'react-map-gl/maplibre'

import { PlainMarker } from './plain-marker'

export { markerAccessibleName, PlainMarker } from './plain-marker'

// Whether the map is in 3D right now (use-map-terrain.ts).
export const MapShown3dContext = createContext(false)

// MapLibre turns a marker hidden behind a ridge to 0.2: too faint to find a Moyen by.
// A Moyen in Alerte stays fully opaque.
export function coveredMarkerOpacity(alarmed: boolean): string {
	return alarmed ? '1' : '0.5'
}

// The map's Moyen and POI marker. In 3D it can't be dragged: a drop on a slope records a
// place far from the one aimed at (use-terrain-drag-notice.ts says so to whoever tries).
export function MapMarker({
	alarmed = false,
	draggable,
	...props
}: MarkerProps & { alarmed?: boolean }) {
	const shown3d = useContext(MapShown3dContext)
	const markerRef = useRef<MaplibreMarker>(null)
	// `opacityWhenCovered` is only read when react-map-gl builds the marker.
	useEffect(() => {
		markerRef.current?.setOpacity(undefined, coveredMarkerOpacity(alarmed))
	}, [alarmed])
	return (
		<PlainMarker
			ref={markerRef}
			{...props}
			opacityWhenCovered={coveredMarkerOpacity(alarmed)}
			draggable={!!draggable && !shown3d}
		/>
	)
}
