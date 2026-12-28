import {
	GeoJSONSource,
	Images,
	Layer,
	type LayerProps,
	type LineLayerProps,
} from '@maplibre/maplibre-react-native'

import type { TourTrace } from '../lib/tour-trace'
import { tourMapColors } from '../theme/tour-map-colors'

// The trip in progress' casing (MapScreen.RouteLayers.tsx): the legs go below it.
const ROUTE_CASING_LAYER_ID = 'poi-assignment-route-casing-layer'

const ARROW_IMAGE = 'tour-leg-arrow'
const ARROW_IMAGES = {
	[ARROW_IMAGE]: { source: require('../assets/map-icons/tour-leg-arrow.png'), sdf: true },
}
type LineLayer = Exclude<Extract<LayerProps, { type: 'line' }>, LineLayerProps>
const ROUTE: LineLayer['filter'] = ['==', ['get', 'kind'], 'route']
const NO_PATH: LineLayer['filter'] = ['==', ['get', 'kind'], 'noPath']
const ROUND: LineLayer['layout'] = { 'line-cap': 'round', 'line-join': 'round' }

// The planned legs of the crew's Tournée, below the trip in progress (`beforeId`: a
// layer mounted after the route's would otherwise land above it). Plain blue edged in white
// with small arrows; a leg without a path is a dotted grey straight line. `trace` is memoized
// by the caller: a new collection per render once crashed the map (see MapScreen.RouteLayers).
// Rendered after MapScreenRouteLayers, so the layer it goes before already exists.
export function MapScreenTourLayers({ trace }: { trace: TourTrace }) {
	return (
		<>
			<Images images={ARROW_IMAGES} />
			<GeoJSONSource id="tour-trace-source" data={trace}>
				<Layer
					id="tour-trace-no-path-layer"
					type="line"
					beforeId={ROUTE_CASING_LAYER_ID}
					filter={NO_PATH}
					layout={ROUND}
					paint={{
						'line-color': tourMapColors.noPath,
						'line-width': 2.5,
						'line-dasharray': [1.5, 1.5],
					}}
				/>
				<Layer
					id="tour-trace-casing-layer"
					type="line"
					beforeId={ROUTE_CASING_LAYER_ID}
					filter={ROUTE}
					layout={ROUND}
					paint={{ 'line-color': tourMapColors.legCasing, 'line-width': 5 }}
				/>
				<Layer
					id="tour-trace-line-layer"
					type="line"
					beforeId={ROUTE_CASING_LAYER_ID}
					filter={ROUTE}
					layout={ROUND}
					paint={{ 'line-color': tourMapColors.leg, 'line-width': 2.5 }}
				/>
				<Layer
					id="tour-trace-arrow-layer"
					type="symbol"
					beforeId={ROUTE_CASING_LAYER_ID}
					filter={ROUTE}
					layout={{
						'symbol-placement': 'line',
						'symbol-spacing': 90,
						'icon-image': ARROW_IMAGE,
						'icon-size': 10 / 64,
						'icon-allow-overlap': true,
						'icon-ignore-placement': true,
						'icon-rotation-alignment': 'map',
					}}
					paint={{ 'icon-color': tourMapColors.legCasing }}
				/>
			</GeoJSONSource>
		</>
	)
}
