import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native'

import type { LocationReading } from '../lib/location/types'
import { MARKER_PULSE_LAYER_ID } from '../lib/marker-feature'
import { mapColors } from '../theme/map-colors'
import { RouteDeviationLayer } from './MapScreen.RouteDeviationLayer'

interface Props {
	showArrivalZoneCircle: boolean
	// Only the destination POI Type's color is read here; `undefined` mirrors the original
	// `myDestinationPoiType &&` check (the object always has a `color` once it exists).
	arrivalZonePoiColor: string | undefined
	arrivalZoneCircleGeoJSON: GeoJSON.FeatureCollection
	lastReading: LocationReading | null
	accuracyCircleGeoJSON: GeoJSON.FeatureCollection
	routeTraceGeoJSON: GeoJSON.FeatureCollection
	deviationGeoJSON?: GeoJSON.FeatureCollection // Dashed, to the route left without network
}

// The destination arrival-zone circle, the self GPS-accuracy circle, and the route
// trace. Presentational: every collection is built by MapScreen and passed as-is, never
// recomputed here (a fresh FeatureCollection per render caused an OOM crash).
export function MapScreenRouteLayers({
	showArrivalZoneCircle,
	arrivalZonePoiColor,
	arrivalZoneCircleGeoJSON,
	lastReading,
	accuracyCircleGeoJSON,
	routeTraceGeoJSON,
	deviationGeoJSON,
}: Props) {
	return (
		<>
			{showArrivalZoneCircle && arrivalZonePoiColor !== undefined && (
				<GeoJSONSource id="poi-arrival-zone-circle-source" data={arrivalZoneCircleGeoJSON}>
					{/* Discreet, same transparency/no-outline-emphasis treatment
					as the self accuracy circle below, tinted with the destination's
					own POI Type color instead of the theme's primary tint so it stays
					visually distinct from it if both are visible at once. */}
					<Layer
						id="poi-arrival-zone-circle-layer"
						type="fill"
						paint={{
							'fill-color': arrivalZonePoiColor,
							'fill-opacity': 0.15,
							'fill-outline-color': arrivalZonePoiColor,
						}}
					/>
				</GeoJSONSource>
			)}
			{lastReading && (
				<GeoJSONSource id="self-accuracy-circle-source" data={accuracyCircleGeoJSON}>
					{/* Discreet: theme's primary tint (matches the self-marker's
					own background circle color below), strong transparency, no
					aggressive outline — a thin, slightly more opaque edge is enough
					to read the boundary without competing with the map underneath. */}
					<Layer
						id="self-accuracy-circle-layer"
						type="fill"
						paint={{
							'fill-color': mapColors.arrivalZone,
							'fill-opacity': 0.15,
							'fill-outline-color': mapColors.arrivalZone,
						}}
					/>
				</GeoJSONSource>
			)}
			<GeoJSONSource id="poi-assignment-route-source" data={routeTraceGeoJSON}>
				{/* navigation-app look: a wider, darker "casing" line under a narrower, lighter
				one (MapLibre has no line border; App PC's operation-map.tsx does the same).
				`beforeId` keeps the route (and the Tournée below it) under the markers. */}
				<Layer
					id="poi-assignment-route-casing-layer"
					type="line"
					beforeId={MARKER_PULSE_LAYER_ID}
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					paint={{ 'line-color': mapColors.routeCasing, 'line-width': 6 }}
				/>
				<Layer
					id="poi-assignment-route-line-layer"
					type="line"
					beforeId={MARKER_PULSE_LAYER_ID}
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					paint={{ 'line-color': mapColors.route, 'line-width': 3 }}
				/>
			</GeoJSONSource>
			<RouteDeviationLayer line={deviationGeoJSON} />
		</>
	)
}
