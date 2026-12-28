import type { Marker as MaplibreMarker } from 'maplibre-gl'
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { Marker, type MarkerProps } from 'react-map-gl/maplibre'

// MapLibre names every marker element « Map marker » and makes it a `role="button"`.
// Ours already hold their own named button (or nothing to activate): left as is, a screen
// reader hears two nested buttons and no name. The marker element becomes a plain box.
function clearMarkerRole(element: HTMLElement) {
	element.removeAttribute('role')
	element.removeAttribute('aria-label')
}

// react-map-gl's Marker, without MapLibre's role and name. They are set by `addTo`, in the
// Marker's own effect, which runs before this one.
export const PlainMarker = forwardRef<MaplibreMarker, MarkerProps>(
	function PlainMarker(props, ref) {
		const markerRef = useRef<MaplibreMarker>(null)
		useImperativeHandle(ref, () => markerRef.current as MaplibreMarker, [])
		useEffect(() => {
			const element = markerRef.current?.getElement()
			if (element) clearMarkerRole(element)
		}, [])
		return <Marker ref={markerRef} {...props} />
	},
)

// What a screen reader says for a POI or Moyen marker: its name, then its Type.
export function markerAccessibleName(name: string, typeName: string | undefined): string {
	return typeName ? `${name}, ${typeName}` : name
}
