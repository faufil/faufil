import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from './default-map-center'

// The camera the map opens on: the URL's viewport, else the wide default view.
export function initialMapViewState(
	center: { lat: number; lon: number } | undefined,
	zoom: number | undefined,
) {
	const { lat, lon } = center ?? DEFAULT_MAP_CENTER
	return { longitude: lon, latitude: lat, zoom: zoom ?? (center ? 10 : DEFAULT_MAP_ZOOM) }
}
