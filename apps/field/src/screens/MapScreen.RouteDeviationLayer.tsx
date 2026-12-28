import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native'

import { MARKER_PULSE_LAYER_ID } from '../lib/marker-feature'
import { NO_DEVIATION_LINE } from '../lib/route-deviation'
import { mapColors } from '../theme/map-colors'

// Off the route without network (screen 10): a dashed line from the crew's position to
// the nearest point of the route, white-cased to read on any basemap. Always mounted, empty
// otherwise, so MapLibre keeps the layer order.
export function RouteDeviationLayer({ line }: { line: GeoJSON.FeatureCollection | undefined }) {
	return (
		<GeoJSONSource id="route-deviation-source" data={line ?? NO_DEVIATION_LINE}>
			<Layer
				id="route-deviation-casing-layer"
				type="line"
				beforeId={MARKER_PULSE_LAYER_ID}
				paint={{ 'line-color': mapColors.symbolWhite, 'line-width': 6 }}
			/>
			<Layer
				id="route-deviation-line-layer"
				type="line"
				beforeId={MARKER_PULSE_LAYER_ID}
				paint={{ 'line-color': mapColors.darkInk, 'line-width': 3, 'line-dasharray': [2, 1.5] }}
			/>
		</GeoJSONSource>
	)
}
