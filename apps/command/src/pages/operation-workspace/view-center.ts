import type { GeoPoint, MapBounds } from './poi-panel-filter'

// What the map reports after each move. The center is the camera's own: on a tilted map the
// bounds reach toward the horizon, and their middle sits well above it.
export type MapView = MapBounds & { center: GeoPoint }

export function readMapView(map: {
	getBounds(): {
		getNorth(): number
		getSouth(): number
		getEast(): number
		getWest(): number
	}
	getCenter(): { lat: number; lng: number }
}): MapView {
	const bounds = map.getBounds()
	const { lat, lng } = map.getCenter()
	return {
		north: bounds.getNorth(),
		south: bounds.getSouth(),
		east: bounds.getEast(),
		west: bounds.getWest(),
		center: { lat, lon: lng },
	}
}

// What the panels call the view center. The live camera comes first: the URL only
// follows the operator's gestures, not the auto-framing or a "Localiser".
export function viewCenterOf(
	view: MapView | null,
	fallback: { lat?: number; lon?: number } | undefined,
): GeoPoint | undefined {
	if (view) return view.center
	const { lat, lon } = fallback ?? {}
	return lat !== undefined && lon !== undefined ? { lat, lon } : undefined
}

// A search or a "Localiser" moves the camera without writing the URL, so the URL
// alone no longer says whether someone already aimed the map. A resize keeps the center.
export function isAtCenter(camera: { lat: number; lng: number }, center: GeoPoint): boolean {
	return Math.abs(camera.lat - center.lat) < 1e-6 && Math.abs(camera.lng - center.lon) < 1e-6
}
