import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Layer, Source, useMap } from 'react-map-gl/maplibre'

import { PlainMarker } from '../plain-marker'
import { contoursOf, shadeGeoJSON } from './access-area-model'
import { INK, INK_LABEL, NO_CLICK } from './measure-ink'
import type { AccessAreas } from './use-access-areas'

// Under the Zones, so under every operational layer drawn after them (trips, Alertes,
// Objets); the markers and their labels are above the map anyway. Only an anchor
// already on the map: MapLibre refuses a layer before a missing one.
const SHADE_ANCHOR = 'zones-fill-layer'

// One step: a single duration reads at once. Several: each step stacks on the previous one.
const shadeOpacity = (steps: number) => (steps > 1 ? 0.2 : 0.35)

/** Must be a child of <MapLibreMap>. « Zone d'accès » on the map. */
export function AccessAreaLayer({ areas }: { areas: AccessAreas }) {
	const { t } = useTranslation()
	const { current: map } = useMap()
	const beforeId = map?.getMap().getLayer(SHADE_ANCHOR) ? SHADE_ANCHOR : undefined
	const { result, fresh, contourId, onlyLargest } = areas
	const shade = useMemo(
		() => (fresh && result ? shadeGeoJSON(result.unions) : null),
		[fresh, result],
	)
	const contours = useMemo(
		() => (contourId && result ? contoursOf(result, contourId, onlyLargest) : null),
		[contourId, onlyLargest, result],
	)
	return (
		<>
			{shade && (
				<Source id="map-measure-area-shade-source" type="geojson" data={shade}>
					<Layer
						id="map-measure-area-shade"
						type="fill"
						beforeId={beforeId}
						paint={{ 'fill-color': INK, 'fill-opacity': shadeOpacity(shade.features.length) }}
					/>
				</Source>
			)}
			{contours && (
				<Source id="map-measure-area-contour-source" type="geojson" data={contours.lines}>
					<Layer
						id="map-measure-area-contour-casing"
						type="line"
						layout={{ 'line-join': 'round' }}
						paint={{ 'line-color': '#ffffff', 'line-width': 5 }}
					/>
					<Layer
						id="map-measure-area-contour"
						type="line"
						layout={{ 'line-join': 'round' }}
						paint={{ 'line-color': INK, 'line-width': 2.5 }}
					/>
				</Source>
			)}
			{contours?.labels.map(({ minutes, label }) => (
				<PlainMarker key={minutes} longitude={label[0]} latitude={label[1]} style={NO_CLICK}>
					<span
						data-testid="map-measure-area-label"
						className={`rounded-md px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums ring-2 ring-white ${INK_LABEL}`}
					>
						{t('workspace.map.measure.areaMinutes', { minutes })}
					</span>
				</PlainMarker>
			))}
		</>
	)
}
