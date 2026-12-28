import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Layer, Source, useMap } from 'react-map-gl/maplibre'

import { computeRouteMidpoint } from '@/lib/route-visualization'
import { cn } from '@/lib/utils'

import { useNow } from '../asset-row-secondary-line'
import { PlainMarker } from '../plain-marker'
import type { BetweenAsset } from './between-assets-model'
import { betweenLinkText } from './between-link-text'
import { INK, INK_LABEL, MUTED, MUTED_LABEL, NO_CLICK } from './measure-ink'
import type { BetweenTable } from './use-between-table'

// The table takes 40 % of the map at most, with its 12 px margin.
const TABLE_SHARE = 0.4
const TABLE_MARGIN = 12

export function tableFrame(assets: BetweenAsset[]): [number, number, number, number] | null {
	if (assets.length === 0) return null
	const lons = assets.map((asset) => asset.lon)
	const lats = assets.map((asset) => asset.lat)
	return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)]
}

// Opening the table frames every Moyen above it, once: the camera is the user's afterwards.
function useFrameAboveTable(assets: BetweenAsset[]) {
	const { current: map } = useMap()
	// biome-ignore lint/correctness/useExhaustiveDependencies: frames once, when the table opens.
	useEffect(() => {
		const bounds = tableFrame(assets)
		if (!map || !bounds) return
		const height = map.getContainer().clientHeight
		const bottom = Math.round(height * TABLE_SHARE) + TABLE_MARGIN + 48
		map.fitBounds(bounds, {
			padding: { top: 72, left: 60, right: 60, bottom },
			maxZoom: 15,
			duration: 600,
		})
	}, [map])
}

function ValueLabel({ table }: { table: BetweenTable }) {
	const { t, i18n } = useTranslation()
	const now = useNow()
	const { cell, rows, mode, route } = table
	const link = rows
		.find(({ from }) => from.id === cell?.fromId)
		?.cells.find(({ to }) => to.id === cell?.toId)?.link
	const midpoint = route && computeRouteMidpoint(route.coordinates)
	if (!link || !midpoint) return null
	const value = betweenLinkText(t, mode, link, i18n.language, now)
	return (
		<PlainMarker longitude={midpoint[0]} latitude={midpoint[1]} style={NO_CLICK}>
			<span
				data-testid="map-measure-table-label"
				className={cn(
					'rounded-md px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums ring-2 ring-white',
					value.muted ? MUTED_LABEL : INK_LABEL,
				)}
			>
				{value.text}
			</span>
		</PlainMarker>
	)
}

/** Must be a child of <MapLibreMap>. The trip of the case hovered in the table. */
export function TableRouteLayer({ table }: { table: BetweenTable }) {
	useFrameAboveTable(table.assets)
	const { route } = table
	const data = useMemo<GeoJSON.FeatureCollection>(
		() => ({
			type: 'FeatureCollection',
			features: route
				? [
						{
							type: 'Feature',
							properties: {},
							geometry: { type: 'LineString', coordinates: route.coordinates },
						},
					]
				: [],
		}),
		[route],
	)
	// In travel time, a straight line while the trip is asked, or without one (a drone).
	const waiting = table.mode === 'travel' && route && !route.routed
	return (
		<>
			<Source id="map-measure-table-source" type="geojson" data={data}>
				<Layer
					id="map-measure-table-casing"
					type="line"
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					paint={{ 'line-color': '#ffffff', 'line-width': 7 }}
				/>
				<Layer
					id="map-measure-table-line"
					type="line"
					layout={{ 'line-cap': 'round', 'line-join': 'round' }}
					paint={{ 'line-color': waiting ? MUTED : INK, 'line-width': 3.5 }}
				/>
			</Source>
			<ValueLabel table={table} />
		</>
	)
}
