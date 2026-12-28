import { Layer, Source } from 'react-map-gl/maplibre'

import type { buildDebugPositionsGeoJSON } from '@/lib/debug-positions-geojson'
import type { buildActiveZonesGeoJSON, buildRouteLinesGeoJSON } from '@/lib/operation-map-geometry'
import type { buildMultiAssetTrailBreadcrumbs } from '@/lib/trail-breadcrumbs'

type ActiveZonesGeoJSON = ReturnType<typeof buildActiveZonesGeoJSON>
type RouteLinesGeoJSON = ReturnType<typeof buildRouteLinesGeoJSON>
type TrailLineGeoJSON = ReturnType<typeof buildMultiAssetTrailBreadcrumbs>['lineGeoJSON']
type DebugPositionsGeoJSON = ReturnType<typeof buildDebugPositionsGeoJSON>['geoJSON']

// The map's four static <Source>/<Layer> pairs (Zones, POI-assignment routes,
// Asset trail, debug positions), pulled out of `OperationMap`'s JSX return. Pure data →
// paint, no callbacks — must stay a child of <MapLibreMap> (same MapLibre context), so
// the caller renders this alongside <MapEntityLayers>, not standalone.
interface MapSourceLayersProps {
	activeZonesGeoJSON: ActiveZonesGeoJSON
	routeLinesGeoJSON: RouteLinesGeoJSON
	trailLineGeoJSON: TrailLineGeoJSON
	debugPositionsGeoJSON: DebugPositionsGeoJSON
}

export function MapSourceLayers({
	activeZonesGeoJSON,
	routeLinesGeoJSON,
	trailLineGeoJSON,
	debugPositionsGeoJSON,
}: MapSourceLayersProps) {
	return (
		<>
			<Source id="zones-source" type="geojson" data={activeZonesGeoJSON}>
				<Layer
					id="zones-fill-layer"
					type="fill"
					paint={{ 'fill-color': ['get', 'fillColor'], 'fill-opacity': 0.35 }}
				/>
				<Layer
					id="zones-line-solid-layer"
					type="line"
					filter={['==', ['get', 'strokeStyle'], 'solid']}
					paint={{ 'line-color': ['get', 'strokeColor'], 'line-width': ['get', 'strokeWidth'] }}
				/>
				<Layer
					id="zones-line-dashed-layer"
					type="line"
					filter={['==', ['get', 'strokeStyle'], 'dashed']}
					paint={{
						'line-color': ['get', 'strokeColor'],
						'line-width': ['get', 'strokeWidth'],
						'line-dasharray': [2, 2],
					}}
				/>
			</Source>
			<Source id="poi-assignment-routes-source" type="geojson" data={routeLinesGeoJSON}>
				{/* §3.3.A — the casing (contrast border) is the "Rendu premium" treatment
				(§2.2/§2.3), not the DefaultView's own "ligne fine" look (§2.1): hidden
				entirely unless this route's Asset is the hovered/selected one. */}
				<Layer
					id="poi-assignment-routes-casing-layer"
					type="line"
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					paint={{
						'line-color': '#000000',
						'line-width': 6,
						'line-opacity': ['case', ['get', 'isFocused'], 0.8, 0],
					}}
				/>
				<Layer
					id="poi-assignment-routes-core-layer"
					type="line"
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					paint={{
						'line-color': ['get', 'color'],
						'line-width': ['get', 'width'],
						'line-opacity': ['get', 'opacity'],
					}}
				/>
			</Source>
			<Source id="asset-trail-source" type="geojson" data={trailLineGeoJSON}>
				<Layer
					id="asset-trail-line-layer"
					type="line"
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					// A single, stable paint object for any trail-set size. The old
					// code swapped a `line-gradient` (exactly 1 trailed Moyen) for a
					// `line-color` (2+) — and `line-gradient` can't be cleanly unset via
					// setPaintProperty, so react-map-gl's paint reconciliation blinked the
					// trail every time the set crossed 1↔2 (e.g. hovering a second Moyen,
					// or a route appearing/re-rendering). The oldest→newest fade is back as a
					// per-feature `opacity` (trail-breadcrumbs.ts splits each Moyen's trail
					// into small per-edge segments, each carrying its own value) rather than
					// `line-gradient` — same "paint object shape never changes" invariant, so
					// it can't reintroduce the blink.
					paint={{
						'line-width': 5,
						'line-color': ['get', 'color'],
						'line-opacity': ['get', 'opacity'],
					}}
				/>
			</Source>
			<Source id="debug-positions-source" type="geojson" data={debugPositionsGeoJSON}>
				<Layer
					id="debug-positions-line-layer"
					type="line"
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					paint={{ 'line-color': ['get', 'color'], 'line-width': 2, 'line-dasharray': [2, 1] }}
				/>
			</Source>
		</>
	)
}
