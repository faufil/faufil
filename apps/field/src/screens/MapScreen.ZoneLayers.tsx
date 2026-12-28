import { GeoJSONSource, Layer, type PressEventWithFeatures } from '@maplibre/maplibre-react-native'
import type { NativeSyntheticEvent } from 'react-native'

import {
	ZONE_FILL_LAYER_ID,
	ZONE_LINE_DASHED_LAYER_ID,
	ZONE_LINE_SOLID_LAYER_ID,
	ZONE_SOURCE_ID,
} from '../lib/zone-feature'
import type { MapLabelInk } from '../theme/map-colors'
import { MapScreenZoneLabelLayers } from './MapScreen.LabelLayers'

interface Props {
	zoneGeoJSON: GeoJSON.FeatureCollection
	onZonePress: (event: NativeSyntheticEvent<PressEventWithFeatures>) => void
	labelInk: MapLabelInk
}

// Zone polygons: the map's own bottom GL
// tier, drawn below every point marker so a Moyen/POI icon sitting inside a
// Zone always stays legible. Fill + solid/dashed line-casing, same pattern
// App PC's own operation-map.tsx already draws Zones with.
//
// Extracted out of MapScreen's own JSX as a thin, purely presentational
// wrapper: `zoneGeoJSON` is built by MapScreen (buildZoneFeatureCollection)
// and passed down as-is — this component must never recompute it (see
// MapScreen's own comment on referential stability and the OOM crash a fresh
// FeatureCollection reference per render caused).
export function MapScreenZoneLayers({ zoneGeoJSON, onZonePress, labelInk }: Props) {
	return (
		<>
			<GeoJSONSource id={ZONE_SOURCE_ID} data={zoneGeoJSON} onPress={onZonePress}>
				<Layer
					id={ZONE_FILL_LAYER_ID}
					type="fill"
					paint={{ 'fill-color': ['get', 'fillColor'], 'fill-opacity': 0.35 }}
				/>
				<Layer
					id={ZONE_LINE_SOLID_LAYER_ID}
					type="line"
					filter={['==', ['get', 'strokeStyle'], 'solid']}
					paint={{ 'line-color': ['get', 'strokeColor'], 'line-width': ['get', 'strokeWidth'] }}
				/>
				<Layer
					id={ZONE_LINE_DASHED_LAYER_ID}
					type="line"
					filter={['==', ['get', 'strokeStyle'], 'dashed']}
					paint={{
						'line-color': ['get', 'strokeColor'],
						'line-width': ['get', 'strokeWidth'],
						'line-dasharray': [2, 2],
					}}
				/>
			</GeoJSONSource>
			{/* The Zone names, in a source of their own (see that file). */}
			<MapScreenZoneLabelLayers zoneGeoJSON={zoneGeoJSON} ink={labelInk} />
		</>
	)
}
