import { Layer, Source } from 'react-map-gl/maplibre'

import {
	DISPATCH_STRAIGHT_LINE_COLOR,
	type buildDispatchStraightLinesGeoJSON,
} from '@/lib/dispatch-straight-lines'

// The straight dashed blue line of a Dépêche without a computed route. Must be a
// child of <MapLibreMap>, alongside <MapSourceLayers>.
export function DispatchStraightLinesLayer({
	data,
}: {
	data: ReturnType<typeof buildDispatchStraightLinesGeoJSON>
}) {
	return (
		<Source id="dispatch-straight-lines-source" type="geojson" data={data}>
			<Layer
				id="dispatch-straight-lines-layer"
				type="line"
				layout={{ 'line-cap': 'round' }}
				paint={{
					'line-color': DISPATCH_STRAIGHT_LINE_COLOR,
					'line-width': 2.5,
					'line-opacity': ['get', 'opacity'],
					'line-dasharray': [0.1, 2],
				}}
			/>
		</Source>
	)
}
