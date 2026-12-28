import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native'
import { useMemo } from 'react'

import { mapColors } from '../theme/map-colors'

export const SEARCH_PLACE_SOURCE_ID = 'search-place'

interface Props {
	place: { lat: number; lon: number } | null
	id?: string // Also the place of a message, under its own id
}

// A place picked from the search (planche 18): a dark disc, a white ring and a pin.
// The pin sprite is the one MapScreen.MarkerLayers already registers (`poi-map-pin`).
export function MapScreenSearchPlaceLayer({ place, id = SEARCH_PLACE_SOURCE_ID }: Props) {
	const lat = place?.lat
	const lon = place?.lon
	const data = useMemo<GeoJSON.FeatureCollection | null>(
		() =>
			lat !== undefined && lon !== undefined
				? {
						type: 'FeatureCollection',
						features: [
							{
								type: 'Feature',
								geometry: { type: 'Point', coordinates: [lon, lat] },
								properties: {},
							},
						],
					}
				: null,
		[lat, lon],
	)
	if (!data) return null
	return (
		<GeoJSONSource id={id} data={data}>
			<Layer
				id={`${id}-disc`}
				type="circle"
				paint={{
					'circle-radius': 20,
					'circle-color': mapColors.darkInk,
					'circle-stroke-width': 3,
					'circle-stroke-color': mapColors.symbolWhite,
				}}
			/>
			<Layer
				id={`${id}-pin`}
				type="symbol"
				layout={{
					'icon-image': 'poi-map-pin',
					'icon-size': 20 / 64,
					'icon-allow-overlap': true,
					'icon-ignore-placement': true,
				}}
				paint={{ 'icon-color': mapColors.symbolWhite }}
			/>
		</GeoJSONSource>
	)
}
