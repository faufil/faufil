import { createContext } from 'react'
import type { MarkerEvent } from 'react-map-gl/maplibre'

import type { MeasureLabels } from './measure-labels'
import type { MeasurePoint } from './measure-model'

export type MeasurePick = ((point: MeasurePoint) => void) | null

// While the Distance tab is open, a click on a Moyen or a POI adds a point snapped to
// it instead of selecting it or opening its sheet. `null`: the marker does what it always did.
export const MeasurePickContext = createContext<MeasurePick>(null)

// What « Mesurer » gives the markers: its click, the time beside each name.
export type MarkerMeasure = { pick: MeasurePick; labels: MeasureLabels }

// A marker click also reaches the map, which would add a second point under the POI.
export function pickPoi(
	event: MarkerEvent<MouseEvent>,
	pick: NonNullable<MeasurePick>,
	id: string,
) {
	event.originalEvent.stopPropagation()
	pick({ kind: 'poi', id })
}
