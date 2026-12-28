import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Layer, Source } from 'react-map-gl/maplibre'

import { ARROW_IMAGE, useRoutingArrowImage } from './routing-arrow-image'
import { buildRoutingPoiMarks, setRoutingPoiMarks } from './routing-poi-marks'
import { tourGeoJSON } from './routing-view'
import { useRoutingView } from './use-routing-view'

interface RoutingMapProps {
	operationId: string
	assets: { id: string; name: string }[]
}

const LINE_LAYOUT = { 'line-cap': 'round', 'line-join': 'round' } as const

// Every Tournée in full: the current trip solid, the following ones dashed, and
// the passing order next to each POI. Mounted inside the Operation map, on this tab only.
export function RoutingMapLayer({ operationId, assets }: RoutingMapProps) {
	const { cards, colors } = useRoutingView(operationId, assets)
	const geojson = useMemo(() => tourGeoJSON(cards, colors), [cards, colors])

	useRoutingArrowImage()
	useEffect(() => {
		setRoutingPoiMarks(buildRoutingPoiMarks(cards, colors))
		return () => setRoutingPoiMarks(null)
	}, [cards, colors])

	return (
		<>
			<Source id="routing-tours" type="geojson" data={geojson}>
				<Layer
					id="routing-tours-casing"
					type="line"
					layout={LINE_LAYOUT}
					paint={{ 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.85 }}
				/>
				<Layer
					id="routing-tours-current"
					type="line"
					filter={['==', ['get', 'planned'], false]}
					layout={LINE_LAYOUT}
					paint={{ 'line-color': ['get', 'color'], 'line-width': 4 }}
				/>
				<Layer
					id="routing-tours-planned"
					type="line"
					filter={['==', ['get', 'planned'], true]}
					layout={LINE_LAYOUT}
					paint={{ 'line-color': ['get', 'color'], 'line-width': 3, 'line-dasharray': [0.1, 2] }}
				/>
				<Layer
					id="routing-tours-arrows"
					type="symbol"
					filter={['==', ['get', 'planned'], true]}
					layout={{
						'symbol-placement': 'line',
						'symbol-spacing': 80,
						'icon-image': ARROW_IMAGE,
						'icon-size': 0.6,
						'icon-allow-overlap': true,
						'icon-ignore-placement': true,
						'icon-rotation-alignment': 'map',
					}}
					paint={{
						'icon-color': ['get', 'color'],
						'icon-halo-color': '#ffffff',
						'icon-halo-width': 1.5,
					}}
				/>
			</Source>
		</>
	)
}

export function RoutingLegend() {
	const { t } = useTranslation()
	return (
		<div className="pointer-events-none absolute bottom-7 left-6 z-10 flex flex-col gap-1.5 rounded-lg bg-card px-3 py-2.5 text-xs shadow-md">
			<span className="text-sm font-medium">{t('workspace.routing.legendTitle')}</span>
			{(['current', 'planned'] as const).map((kind) => (
				<span key={kind} className="flex items-center gap-2">
					<svg width="28" height="6" aria-hidden="true">
						<line
							x1="0"
							y1="3"
							x2="28"
							y2="3"
							stroke="currentColor"
							strokeWidth="3"
							strokeDasharray={kind === 'planned' ? '6 4' : undefined}
						/>
					</svg>
					{t(
						kind === 'current' ? 'workspace.routing.legendCurrent' : 'workspace.routing.legendNext',
					)}
				</span>
			))}
			<span className="text-muted-foreground">{t('workspace.routing.legendNote')}</span>
		</div>
	)
}
