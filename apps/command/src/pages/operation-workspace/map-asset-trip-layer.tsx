import { useEffect, useMemo } from 'react'
import { Layer, Marker, Source, useMap } from 'react-map-gl/maplibre'

import { gapLines, tripBounds } from './asset-sheet/asset-sheet-trip-view'
import { useAssetTripDrawing } from './asset-trip-drawing'
import { MapAssetHistoryLayer } from './map-asset-history-layer'

// The Trajets chosen in a Moyen's sheet: the Trajet in a solid line at
// its status colour, a gap dotted in the same colour, the planned itinerary dashed grey
// underneath, and the departure, stops and arrival with their time. A white casing keeps
// the line readable on the Plan IGN, the imagery and the dark theme. A child of <MapLibreMap>.
const PLANNED_COLOR = '#6b7280'

type Line = GeoJSON.Feature<GeoJSON.LineString, { kind: 'trip' | 'gap' | 'planned'; color: string }>

export function MapAssetTripLayer() {
	const drawing = useAssetTripDrawing()
	const { current: map } = useMap()

	const data = useMemo<GeoJSON.FeatureCollection<GeoJSON.LineString>>(() => {
		const line = (
			kind: Line['properties']['kind'],
			coordinates: [number, number][],
			color: string,
		): Line => ({
			type: 'Feature',
			properties: { kind, color },
			geometry: { type: 'LineString', coordinates },
		})
		const features = (drawing?.trips ?? []).flatMap((trip) => [
			...(trip.planned ? [line('planned', trip.planned, PLANNED_COLOR)] : []),
			...gapLines(trip.pieces).map((gap) => line('gap', gap, trip.color)),
			...trip.pieces
				.filter((piece) => piece.length > 1)
				.map((piece) => line('trip', piece, trip.color)),
		])
		return { type: 'FeatureCollection', features }
	}, [drawing])

	// biome-ignore lint/correctness/useExhaustiveDependencies: frames once per choice, not on each live reading.
	useEffect(() => {
		const bounds = drawing ? tripBounds(drawing.trips) : null
		if (!map || !bounds) return
		map.fitBounds(bounds, { padding: 80, maxZoom: 16, duration: 600 })
	}, [map, drawing?.frameKey])

	if (!drawing) return null
	if (drawing.light) return <MapAssetHistoryLayer drawing={drawing} /> // « Historique »
	return (
		<>
			<Source id="asset-trip-source" type="geojson" data={data}>
				<Layer
					id="asset-trip-planned-layer"
					type="line"
					filter={['==', ['get', 'kind'], 'planned']}
					layout={{ 'line-cap': 'butt', 'line-join': 'round' }}
					paint={{ 'line-color': PLANNED_COLOR, 'line-width': 3, 'line-dasharray': [2, 1.5] }}
				/>
				<Layer
					id="asset-trip-casing-layer"
					type="line"
					filter={['==', ['get', 'kind'], 'trip']}
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					paint={{ 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.85 }}
				/>
				<Layer
					id="asset-trip-gap-layer"
					type="line"
					filter={['==', ['get', 'kind'], 'gap']}
					layout={{ 'line-cap': 'round' }}
					paint={{ 'line-color': ['get', 'color'], 'line-width': 3, 'line-dasharray': [0.1, 2] }}
				/>
				<Layer
					id="asset-trip-line-layer"
					type="line"
					filter={['==', ['get', 'kind'], 'trip']}
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					paint={{ 'line-color': ['get', 'color'], 'line-width': 4 }}
				/>
			</Source>
			{drawing.trips.flatMap((trip, k) =>
				trip.marks.map((mark, m) => (
					<Marker
						// biome-ignore lint/suspicious/noArrayIndexKey: marks have no identity of their own.
						key={`${k}-${m}`}
						longitude={mark.lon}
						latitude={mark.lat}
						anchor="left"
					>
						<span className="pointer-events-none flex items-center gap-1" data-testid="trip-mark">
							<span
								className="size-3 rounded-full border-2 bg-white"
								style={{ borderColor: trip.color }}
							/>
							<span className="rounded border bg-background px-1.5 py-0.5 text-xs text-foreground shadow-sm">
								{mark.label}
							</span>
						</span>
					</Marker>
				)),
			)}
		</>
	)
}
