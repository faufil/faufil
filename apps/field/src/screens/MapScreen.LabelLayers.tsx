import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native'

import {
	MARKER_CLUSTER_COUNT_LAYER_ID,
	MARKER_CLUSTER_MAX_ZOOM,
	MARKER_CLUSTER_RADIUS,
} from '../lib/marker-feature'
import { TOUR_MARKER } from '../lib/tour-marker'
import { ZONE_LABEL_LAYER_ID } from '../lib/zone-feature'
import { type MapLabelInk, mapColors } from '../theme/map-colors'

// Every text the app draws on the map lives here, in sources of its own. MapLibre lays
// out a tile's layers together: when one symbol layer's font request fails (a style without
// `glyphs`, a font host out of reach offline), the whole tile of that source is dropped, every
// layer of it, circles and fills included. With labels sharing a source with icons and Zone
// fills, "Plan IGN" showed no marker and no Zone at all. A separate source confines that failure.
//
// `text-font` stays REQUIRED on each layer: without it MapLibre asks for
// its default stack ("Open Sans Regular,Arial Unicode MS Regular"), which no
// basemap here serves. Only "Noto Sans Regular/Italic/Bold" resolve.
//
// A name's text and halo follow the basemap shown (`mapLabelInk`), not the theme.

export const MARKER_LABEL_SOURCE_ID = 'teammate-poi-label-source'
export const MARKER_LABEL_LAYER_ID = 'teammate-poi-label-layer'
export const ZONE_LABEL_SOURCE_ID = 'zone-label-source'

// Same data and cluster settings as the marker source (MapScreen.MarkerLayers.tsx): supercluster
// is deterministic, so a label shows exactly for the markers drawn alone, a count over each bubble.
export function MapScreenMarkerLabelLayers({
	markerGeoJSON,
	ink,
}: { markerGeoJSON: GeoJSON.FeatureCollection; ink: MapLabelInk }) {
	return (
		<GeoJSONSource
			id={MARKER_LABEL_SOURCE_ID}
			data={markerGeoJSON}
			cluster
			clusterRadius={MARKER_CLUSTER_RADIUS}
			clusterMaxZoom={MARKER_CLUSTER_MAX_ZOOM}
		>
			<Layer
				id={MARKER_LABEL_LAYER_ID}
				type="symbol"
				filter={['!', ['has', 'point_count']]}
				layout={{
					'text-field': ['get', 'name'],
					'text-font': ['Noto Sans Regular'],
					'text-size': 11,
					'text-offset': [0, 1.4],
					'text-anchor': 'top',
					// On collision only the name disappears; the icon, in the
					// marker source, always stays on its coordinate.
					'text-allow-overlap': false,
					'symbol-sort-key': ['get', 'symbolSortKey'],
				}}
				paint={{
					'text-color': ink.text,
					'text-opacity': ['get', 'markerOpacity'],
					'text-halo-color': ink.halo,
					'text-halo-width': 1,
				}}
			/>
			<Layer
				id={MARKER_CLUSTER_COUNT_LAYER_ID}
				type="symbol"
				filter={['has', 'point_count']}
				layout={{
					'text-field': ['get', 'point_count_abbreviated'],
					'text-font': ['Noto Sans Bold'],
					'text-size': 13,
					'text-allow-overlap': true,
					'text-ignore-placement': true,
				}}
				paint={{ 'text-color': mapColors.symbolWhite }}
			/>
			<Layer {...TOUR_MARKER.rankLayer} />
		</GeoJSONSource>
	)
}

// The Zone's name at the polygon centroid (symbol-placement defaults to
// the label point for a Polygon). A halo keeps it legible over the Zone fill.
export function MapScreenZoneLabelLayers({
	zoneGeoJSON,
	ink,
}: { zoneGeoJSON: GeoJSON.FeatureCollection; ink: MapLabelInk }) {
	return (
		<GeoJSONSource id={ZONE_LABEL_SOURCE_ID} data={zoneGeoJSON}>
			<Layer
				id={ZONE_LABEL_LAYER_ID}
				type="symbol"
				layout={{
					'text-field': ['get', 'name'],
					'text-font': ['Noto Sans Regular'],
					'text-size': 12,
				}}
				paint={{
					'text-color': ink.text,
					'text-halo-color': ink.halo,
					'text-halo-width': 1.5,
				}}
			/>
		</GeoJSONSource>
	)
}
