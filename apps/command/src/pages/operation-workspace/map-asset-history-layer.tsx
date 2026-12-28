import { useMemo } from 'react'
import { Layer, Marker, Source } from 'react-map-gl/maplibre'

import { gapLines } from './asset-sheet/asset-sheet-trip-view'
import type { AssetTripDrawing } from './asset-trip-drawing'

// What « Historique » draws, through `MapAssetTripLayer`, which frames it.
// The day's Trajets in a light line at the colour of each status, a gap dotted, and « Ici à
// 13:32 » where the Moyen was at the chosen event, black on any map and theme (capture 08).
// A child of <MapLibreMap>.
const LIGHT_OPACITY = 0.55

type Line = GeoJSON.Feature<GeoJSON.LineString, { kind: 'trip' | 'gap'; color: string }>

export function MapAssetHistoryLayer({ drawing }: { drawing: AssetTripDrawing }) {
	const data = useMemo<GeoJSON.FeatureCollection<GeoJSON.LineString>>(() => {
		const line = (
			kind: Line['properties']['kind'],
			coordinates: [number, number][],
			color: string,
		) =>
			({
				type: 'Feature',
				properties: { kind, color },
				geometry: { type: 'LineString', coordinates },
			}) satisfies Line
		const features = drawing.trips.flatMap((trip) => [
			...gapLines(trip.pieces).map((gap) => line('gap', gap, trip.color)),
			...trip.pieces
				.filter((piece) => piece.length > 1)
				.map((piece) => line('trip', piece, trip.color)),
		])
		return { type: 'FeatureCollection', features }
	}, [drawing])

	return (
		<>
			<Source id="asset-history-source" type="geojson" data={data}>
				<Layer
					id="asset-history-gap-layer"
					type="line"
					filter={['==', ['get', 'kind'], 'gap']}
					layout={{ 'line-cap': 'round' }}
					paint={{
						'line-color': ['get', 'color'],
						'line-width': 3,
						'line-dasharray': [0.1, 2],
						'line-opacity': LIGHT_OPACITY,
					}}
				/>
				<Layer
					id="asset-history-line-layer"
					type="line"
					filter={['==', ['get', 'kind'], 'trip']}
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					paint={{ 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': LIGHT_OPACITY }}
				/>
			</Source>
			{drawing.here && (
				<Marker
					longitude={drawing.here.lon}
					latitude={drawing.here.lat}
					anchor="left"
					style={{ zIndex: 2 }}
				>
					<span
						className="pointer-events-none flex items-center gap-1.5"
						data-testid="history-here"
					>
						<span className="size-5 rounded-full border-[5px] border-neutral-900 bg-white shadow" />
						<span className="whitespace-nowrap rounded bg-neutral-900 px-1.5 py-0.5 text-xs font-medium text-white shadow-sm">
							{drawing.here.label}
						</span>
					</span>
				</Marker>
			)}
		</>
	)
}
