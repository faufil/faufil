import type { ReactNode } from 'react'

import { MapShown3dContext } from '../map-marker'
import { MeasureLabelsContext, NO_MEASURE_LABELS } from './measure-labels'
import { type MarkerMeasure, MeasurePickContext } from './measure-pick-context'
import { NO_SPOTS } from './measure-spots'

export type { MarkerMeasure }

const NO_MARKER_MEASURE: MarkerMeasure = {
	pick: null,
	labels: NO_MEASURE_LABELS,
	spots: NO_SPOTS,
	aimFrom: null,
}

/** What every map marker reads: 3D or not, and « Mesurer »'s click and times. */
export function MapMarkerContexts(props: {
	shown3d: boolean
	measure: MarkerMeasure | undefined
	children: ReactNode
}) {
	const { pick, labels } = props.measure ?? NO_MARKER_MEASURE
	return (
		<MapShown3dContext.Provider value={props.shown3d}>
			<MeasurePickContext.Provider value={pick}>
				<MeasureLabelsContext.Provider value={labels}>
					{props.children}
				</MeasureLabelsContext.Provider>
			</MeasurePickContext.Provider>
		</MapShown3dContext.Provider>
	)
}
