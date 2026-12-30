import { useCallback, useMemo } from 'react'
import type { MapLayerMouseEvent } from 'react-map-gl/maplibre'

import { labelledLinks } from './between-assets-layer'
import { useMeasureLabels } from './measure-labels'
import type { MeasurePoint } from './measure-model'
import type { MarkerMeasure, MeasurePick } from './measure-pick-context'
import { NO_SPOTS, legSpots, linkSpots, spotsKey } from './measure-spots'
import type { MeasureTab } from './measure-tab'
import type { AccessAreas } from './use-access-areas'
import type { BetweenAssets } from './use-between-assets'
import type { MapMeasure } from './use-map-measure'

// On a phone: on « Entre moyens » a Moyen or a POI touched becomes the target; on « Zone
// d'accès » a Moyen touched is ticked or unticked. Stable, so the markers keep their memo.
function usePhonePick(
	setTarget: BetweenAssets['toward']['setTarget'],
	toggle: (assetId: string) => void,
	tab: MeasureTab | null, // The tab open on a phone, null when closed or on a desktop
): MeasurePick {
	const aimAt = useCallback(
		(point: MeasurePoint) => {
			if (point.kind !== 'map') setTarget(point)
		},
		[setTarget],
	)
	const tick = useCallback(
		(point: MeasurePoint) => {
			if (point.kind === 'asset') toggle(point.id)
		},
		[toggle],
	)
	if (tab === 'between') return aimAt
	return tab === 'access' ? tick : null
}

// What the open « Mesurer » tab does to the map. Distance takes the marker and map clicks.
// « Entre moyens » puts the time beside each Moyen's name, and with « Point sur la carte » a map
// click places the point, then moves it. « Zone d'accès » rings the Moyens ticked.
// On a phone a touch on the map adds nothing (the viseur does), and on « Entre moyens » a touch
// on a Moyen or a POI makes it the target; on « Zone d'accès » a touch on a Moyen ticks or unticks it.
export function useMeasureMapHandlers({
	measure,
	tab,
	between,
	access,
	phone,
}: {
	measure: MapMeasure
	tab: MeasureTab
	between: BetweenAssets
	access: Pick<AccessAreas, 'rings' | 'toggle'> // `rings`: « Zone d'accès » open, the Moyens ticked
	phone: boolean
}) {
	const { rings, toggle } = access
	const distance = measure.active && tab === 'distance'
	const shown = measure.active && tab === 'between'
	const phoneTab = phone && measure.active ? tab : null
	const phonePick = usePhonePick(between.toward.setTarget, toggle, phoneTab)
	const pick = distance ? measure.pick : phonePick
	const labels = useMeasureLabels(shown ? between : null, rings)
	const all = shown && between.toward.target.kind === 'all'
	const found = distance
		? legSpots(measure.summary.legs)
		: all
			? linkSpots(labelledLinks(between))
			: NO_SPOTS
	const key = spotsKey(found)
	// biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for `found`, a new array each render.
	const spots = useMemo(() => found, [key])
	const last = phone && distance && measure.mode === 'crow' ? measure.placed.at(-1) : undefined
	const [aimLon, aimLat] = [last?.lon, last?.lat]
	const aimFrom = useMemo(
		() => (aimLon == null || aimLat == null ? null : { lon: aimLon, lat: aimLat }),
		[aimLon, aimLat],
	)
	const markers = useMemo<MarkerMeasure>(
		() => ({ pick, labels, spots, aimFrom }),
		[pick, labels, spots, aimFrom],
	)
	const { placePoint, target } = between.toward
	const placing = shown && target.kind === 'point'
	const place = (e: MapLayerMouseEvent) => placePoint({ lat: e.lngLat.lat, lon: e.lngLat.lng })
	return {
		pick,
		markers,
		mapClick: (otherwise: () => void) =>
			phone ? otherwise : distance ? measure.addMapPoint : placing ? place : otherwise,
	}
}
