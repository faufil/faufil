import { useMemo } from 'react'
import type { MapLayerMouseEvent } from 'react-map-gl/maplibre'

import { useMeasureLabels } from './measure-labels'
import type { MarkerMeasure } from './measure-pick-context'
import type { MeasureTab } from './measure-tab'
import type { BetweenAssets } from './use-between-assets'
import type { MapMeasure } from './use-map-measure'

// What the open « Mesurer » tab does to the map. Distance takes the marker and map
// clicks. « Entre moyens » puts the time beside each Moyen's name, and with « Point sur
// la carte » a map click places the point, the next click moves it. Otherwise a map click does
// what it did.
export function useMeasureMapHandlers(
	measure: MapMeasure,
	tab: MeasureTab,
	between: BetweenAssets,
) {
	const distance = measure.active && tab === 'distance'
	const shown = measure.active && tab === 'between'
	const pick = distance ? measure.pick : null
	const labels = useMeasureLabels(shown ? between : null)
	const markers = useMemo<MarkerMeasure>(() => ({ pick, labels }), [pick, labels])
	const { placePoint, target } = between.toward
	const placing = shown && target.kind === 'point'
	const place = (event: MapLayerMouseEvent) =>
		placePoint({ lat: event.lngLat.lat, lon: event.lngLat.lng })
	return {
		pick,
		markers,
		mapClick: (otherwise: () => void) =>
			distance ? measure.addMapPoint : placing ? place : otherwise,
	}
}
