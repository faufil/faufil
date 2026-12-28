import type { RouteGeometry } from '@faufil/domain'
import { Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Layer, Marker, NavigationControl, Source } from 'react-map-gl/maplibre'

import { LocalizedMap as MapLibreMap } from '@/components/localized-map'
import { MAP_STYLES } from '@/lib/map-styles'
import { useStoredBasemap } from '@/lib/use-basemap-fallback'

import { type ProposalCard, proposalGeoJSON } from './distribution-selection'
import { MoyenStartMarkers } from './moyen-start-markers'
import { repeatsColor, routeNumberBorder } from './route-palette'

// A white edge under each line, as in the Routage tab, keeps a dark Tournée colour
// (graphite) visible on the aerial photo.
const CASING = { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.85 } as const

export interface PreviewMapProps {
	cards: ProposalCard[]
	unassigned: { poiId: string; position: { lat: number; lon: number } | null }[]
	// Where each Moyen starts from: its last known position.
	starts: ReadonlyMap<string, { lat: number; lon: number }>
	colors: ReadonlyMap<string, string>
	// The itinerary of each active Dépêche.
	currentLines: { assetId: string; geometry: RouteGeometry }[]
}

export function DistributionPreviewMap({
	cards,
	unassigned,
	starts,
	colors,
	currentLines,
}: PreviewMapProps) {
	const { t } = useTranslation()
	const styleId = useStoredBasemap() // « Rues » if it cannot be reached
	const proposed = proposalGeoJSON(cards, starts, colors)
	const current = {
		type: 'FeatureCollection' as const,
		features: currentLines.map((line) => ({
			type: 'Feature' as const,
			geometry: line.geometry,
			properties: { color: colors.get(line.assetId) ?? '' },
		})),
	}
	// The POI left over are framed too, even when no Tournée came out.
	const coordinates = [...cards.flatMap((card) => card.points), ...unassigned]
		.flatMap((point) => point.position ?? [])
		.concat(cards.flatMap((card) => starts.get(card.assetId) ?? []))
	const lons = coordinates.map((point) => point.lon)
	const lats = coordinates.map((point) => point.lat)

	return (
		<div className="relative h-full w-full">
			<MapLibreMap
				mapStyle={MAP_STYLES[styleId]}
				initialViewState={
					coordinates.length > 0
						? {
								bounds: [
									[Math.min(...lons), Math.min(...lats)],
									[Math.max(...lons), Math.max(...lats)],
								],
								fitBoundsOptions: { padding: 48, maxZoom: 15 },
							}
						: undefined
				}
			>
				<NavigationControl />
				<Source id="distribution-proposed" type="geojson" data={proposed}>
					<Layer id="distribution-proposed-casing" type="line" paint={CASING} />
					<Layer
						id="distribution-proposed-line"
						type="line"
						paint={{ 'line-color': ['get', 'color'], 'line-width': 3, 'line-dasharray': [2, 1.5] }}
					/>
				</Source>
				<Source id="distribution-current" type="geojson" data={current}>
					<Layer id="distribution-current-casing" type="line" paint={CASING} />
					<Layer
						id="distribution-current-line"
						type="line"
						paint={{ 'line-color': ['get', 'color'], 'line-width': 4 }}
					/>
				</Source>
				<MoyenStartMarkers cards={cards} starts={starts} colors={colors} />
				{cards.flatMap((card) =>
					card.points.map((point, index) =>
						point.position ? (
							<Marker
								key={`${card.assetId}-${point.key}`}
								longitude={point.position.lon}
								latitude={point.position.lat}
							>
								<span className="flex items-center gap-1" title={point.name}>
									<span
										className={`flex size-5.5 items-center justify-center rounded-full ${routeNumberBorder(repeatsColor(colors, card.assetId))} text-xs font-semibold text-white shadow`}
										style={{ background: colors.get(card.assetId) }}
									>
										{index + 1}
									</span>
									{point.enRoute && <Lock className="size-3" aria-hidden="true" />}
								</span>
							</Marker>
						) : null,
					),
				)}
				{unassigned.map((entry) =>
					entry.position ? (
						<Marker key={entry.poiId} longitude={entry.position.lon} latitude={entry.position.lat}>
							<span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900 shadow">
								{t('workspace.routing.distribution.unassignedMarker')}
							</span>
						</Marker>
					) : null,
				)}
			</MapLibreMap>
			<div className="pointer-events-none absolute bottom-7 left-3 z-10 flex flex-col gap-1.5 rounded-lg bg-card px-3 py-2.5 text-xs shadow-md">
				<span className="text-sm font-medium">{t('workspace.routing.distribution.preview')}</span>
				{(['current', 'proposed'] as const).map((kind) => (
					<span key={kind} className="flex items-center gap-2">
						<svg width="28" height="6" aria-hidden="true">
							<line
								x1="0"
								y1="3"
								x2="28"
								y2="3"
								stroke="currentColor"
								strokeWidth="3"
								strokeDasharray={kind === 'proposed' ? '6 4' : undefined}
							/>
						</svg>
						{t(
							kind === 'current'
								? 'workspace.routing.legendCurrent'
								: 'workspace.routing.distribution.proposedOrder',
						)}
					</span>
				))}
				<span className="text-muted-foreground">
					{t('workspace.routing.distribution.previewNote')}
				</span>
			</div>
		</div>
	)
}
