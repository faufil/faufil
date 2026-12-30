import { createContext } from 'react'
import type { MarkerEvent } from 'react-map-gl/maplibre'

import type { MeasureLabels } from './measure-labels'
import type { MeasurePoint } from './measure-model'
import type { MeasureSpot } from './measure-spots'

export type MeasurePick = ((point: MeasurePoint) => void) | null

// While the Distance tab is open, a click on a Moyen or a POI adds a point snapped to
// it instead of selecting it or opening its sheet. `null`: the marker does what it always did.
export const MeasurePickContext = createContext<MeasurePick>(null)

// What « Mesurer » gives the markers: its click, the time beside each name, where its values are.
export type MarkerMeasure = {
	pick: MeasurePick
	labels: MeasureLabels
	spots: readonly MeasureSpot[]
	aimFrom: MeasureSpot | null // On a phone, the last point: the next leg's value sits halfway to the viseur
}

// A marker click also reaches the map, which would add a second point under the POI.
export function pickPoi(
	event: MarkerEvent<MouseEvent>,
	pick: NonNullable<MeasurePick>,
	id: string,
) {
	event.originalEvent.stopPropagation()
	pick({ kind: 'poi', id })
}
