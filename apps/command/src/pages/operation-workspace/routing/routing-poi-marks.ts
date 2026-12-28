import { useSyncExternalStore } from 'react'

import { repeatsColor } from './route-palette'
import type { RoutingCard } from './routing-view'

// In the Routage tab a POI of a Tournée is one coloured, numbered disc instead of
// its Type icon, free POI are faded. The tab's layer writes the marks, `PoiMarkerView` in
// the shared entity layers reads them: a tiny store, a marker re-renders on its own mark.
export interface RoutingPoiMark {
	rank: number
	color: string
	repeated?: boolean // Second series of colours, thicker outline
	enRoute: boolean
}

export function buildRoutingPoiMarks(
	cards: RoutingCard[],
	colors: Map<string, string>,
): Map<string, RoutingPoiMark> {
	const marks = new Map<string, RoutingPoiMark>()
	for (const card of cards) {
		for (const point of card.points) {
			if (!point.poiId) continue
			marks.set(point.poiId, {
				rank: point.rank,
				color: colors.get(card.assetId) ?? '',
				repeated: repeatsColor(colors, card.assetId),
				enRoute: point.enRoute,
			})
		}
	}
	return marks
}

// A POI outside every Tournée while the Routage tab is open.
export const FREE_POI = 'free' as const

type PoiMarkState = RoutingPoiMark | typeof FREE_POI | null

let marks: ReadonlyMap<string, RoutingPoiMark> | null = null
const listeners = new Set<() => void>()

export function setRoutingPoiMarks(next: ReadonlyMap<string, RoutingPoiMark> | null) {
	marks = next
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

// `null` outside the Routage tab: the marker is unchanged.
export function useRoutingPoiMark(poiId: string): PoiMarkState {
	return useSyncExternalStore(subscribe, () => (marks ? (marks.get(poiId) ?? FREE_POI) : null))
}
