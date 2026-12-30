import { formatDistanceMeters } from '@faufil/domain'
import { useTranslation } from 'react-i18next'
import { Layer, Source } from 'react-map-gl/maplibre'

import { computeRouteMidpoint } from '@/lib/route-visualization'
import { cn } from '@/lib/utils'

import { PlainMarker } from '../plain-marker'
import { INK, INK_LABEL, MUTED, MUTED_LABEL, NO_CLICK } from './measure-ink'
import type { MeasureLeg } from './measure-model'
import { PointMark } from './measure-point-mark'
import type { MeasureView } from './measure-tab'
import { MeasureTabLayer } from './measure-tab-layer'
import { PhoneAimLayer } from './phone-aim-layer'
import { TableRouteLayer } from './table-route-layer'

// A leg without a path, or still waiting for the server, is a grey dashed straight line.

const solid = (leg: MeasureLeg) => leg.state === 'straight' || leg.state === 'routed'

function legsGeoJSON(legs: MeasureLeg[]): GeoJSON.FeatureCollection {
	return {
		type: 'FeatureCollection',
		features: legs.map((leg) => ({
			type: 'Feature',
			properties: { solid: solid(leg) },
			geometry: { type: 'LineString', coordinates: leg.coordinates },
		})),
	}
}

function LegLabel({ leg }: { leg: MeasureLeg }) {
	const { t, i18n } = useTranslation()
	const midpoint = computeRouteMidpoint(leg.coordinates)
	const text =
		leg.state === 'noPath'
			? t('workspace.map.measure.noPath')
			: leg.distanceMeters != null && formatDistanceMeters(leg.distanceMeters, i18n.language)
	if (!midpoint || !text) return null
	return (
		<PlainMarker longitude={midpoint[0]} latitude={midpoint[1]} style={NO_CLICK}>
			<span
				data-testid="map-measure-leg-label"
				className={cn(
					'rounded-md px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums ring-2 ring-white',
					solid(leg) ? INK_LABEL : MUTED_LABEL,
				)}
			>
				{text}
			</span>
		</PlainMarker>
	)
}

/** Must be a child of <MapLibreMap>. The lines of the tab shown. */
export function MapMeasureLayer({ measure }: { measure: MeasureView }) {
	const { summary, placed, between, table } = measure
	if (!measure.active) return null
	if (table?.open) return <TableRouteLayer table={table} />
	const aim = measure.phone && <PhoneAimLayer measure={measure} />
	if (measure.tab !== 'distance' && between) {
		return (
			<>
				<MeasureTabLayer measure={measure} phone={!!measure.phone} />
				{aim}
			</>
		)
	}
	return (
		<>
			{aim}
			<Source id="map-measure-source" type="geojson" data={legsGeoJSON(summary.legs)}>
				<Layer
					id="map-measure-casing"
					type="line"
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					paint={{ 'line-color': '#ffffff', 'line-width': 6 }}
				/>
				<Layer
					id="map-measure-line"
					type="line"
					filter={['==', ['get', 'solid'], true]}
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					paint={{ 'line-color': INK, 'line-width': 3 }}
				/>
				<Layer
					id="map-measure-dashed"
					type="line"
					filter={['==', ['get', 'solid'], false]}
					paint={{ 'line-color': MUTED, 'line-width': 3, 'line-dasharray': [2, 1.5] }}
				/>
			</Source>
			{summary.legs.map((leg, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: a leg is its place in the list.
				<LegLabel key={index} leg={leg} />
			))}
			{placed.map((point, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: the same Moyen can come back later.
				<PointMark key={index} placed={point} />
			))}
		</>
	)
}
