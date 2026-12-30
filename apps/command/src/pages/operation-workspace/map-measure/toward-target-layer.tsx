import { useMemo } from 'react'
import { Layer, Source } from 'react-map-gl/maplibre'

import { PlainMarker } from '../plain-marker'
import { BetweenAssetsLayer } from './between-assets-layer'
import type { BetweenMode } from './between-assets-model'
import { INK, INK_LABEL, MUTED, NO_CLICK } from './measure-ink'
import type { LatLon, TowardRow } from './toward-target-model'
import type { BetweenAssets } from './use-between-assets'

// Each Moyen's itinerary toward the target, or its straight line as the crow flies. In travel
// time, a Moyen without an itinerary (beyond the first 20, a drone) has no line.
export function towardLinesGeoJSON(
	mode: BetweenMode,
	rows: TowardRow[],
	at: LatLon,
	hoveredId: string | null,
): GeoJSON.FeatureCollection {
	const features = rows.flatMap((row): GeoJSON.Feature[] => {
		if (row.state !== 'ok' || (mode === 'travel' && !row.geometry)) return []
		const coordinates = row.geometry ?? [
			[row.asset.lon, row.asset.lat],
			[at.lon, at.lat],
		]
		const hovered = row.asset.id === hoveredId
		return [
			{ type: 'Feature', properties: { hovered }, geometry: { type: 'LineString', coordinates } },
		]
	})
	// The hovered one last: drawn over the others.
	features.sort((a, b) => Number(a.properties?.hovered) - Number(b.properties?.hovered))
	return { type: 'FeatureCollection', features }
}

/** Must be a child of <MapLibreMap>. « Entre moyens » toward one target. */
export function TowardTargetLayer({ between }: { between: BetweenAssets }) {
	const { rows, at, target } = between.toward
	const hoveredId = between.hoveredAssetId
	const { mode } = between
	const data = useMemo(
		() => (at ? towardLinesGeoJSON(mode, rows, at, hoveredId) : null),
		[mode, rows, at, hoveredId],
	)
	if (!at || !data) return null
	// Hovering a Moyen puts its line forward, the others step back.
	const others = hoveredId ? MUTED : INK
	return (
		<>
			<Source id="map-measure-toward-source" type="geojson" data={data}>
				<Layer
					id="map-measure-toward-casing"
					type="line"
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					paint={{ 'line-color': '#ffffff', 'line-width': ['case', ['get', 'hovered'], 8, 5] }}
				/>
				<Layer
					id="map-measure-toward-line"
					type="line"
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					paint={{
						'line-color': ['case', ['get', 'hovered'], INK, others],
						'line-width': ['case', ['get', 'hovered'], 4, 2.5],
					}}
				/>
			</Source>
			{/* The point clicked is a dot; a POI or a Moyen is its own marker, as on the mockup. */}
			{target.kind === 'point' && (
				<PlainMarker longitude={at.lon} latitude={at.lat} style={NO_CLICK}>
					<span
						data-testid="map-measure-target-mark"
						className={`block size-3 rounded-full ring-2 ring-white ${INK_LABEL}`}
					/>
				</PlainMarker>
			)}
		</>
	)
}

/** « Entre moyens » on the map: toward every Moyen or toward one target. */
export function BetweenTabLayer({ between, thin }: { between: BetweenAssets; thin: boolean }) {
	if (between.toward.target.kind === 'all') {
		return <BetweenAssetsLayer between={between} thin={thin} />
	}
	return <TowardTargetLayer between={between} />
}
