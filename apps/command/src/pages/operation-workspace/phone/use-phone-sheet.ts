import { useCallback, useRef, useState } from 'react'

import type { MeasureEntries } from '../map-measure/measure-entries'

import type { useMapLocate } from '../use-map-locate'
import type { SheetHeight } from './phone-sheet'

// The height of the panel over the map on a phone. Held by the workspace, so
// it is kept from one tab to the next during the visit, and opens at medium.
export function usePhoneSheet() {
	const [sheetHeight, setSheetHeight] = useState<SheetHeight>('medium')
	// px of the map the panel covers, set by the panel (phone-tab-frame.tsx), read by the map.
	const [mapInset, setMapInset] = useState(0)
	// At the high height the map is hidden: showing something on it brings the panel to medium.
	const revealMap = useCallback(
		() => setSheetHeight((height) => (height === 'high' ? 'medium' : height)),
		[],
	)
	// « Mesurer » open: held here, so a tab of the bottom bar closes it, on either side of 768 px.
	const [measureOpen, setMeasureOpen] = useState(false)
	// « Mesurer »'s entries, written by the map at each render, read by the selection's « ⋯ » when it opens.
	const measureEntries = useRef<MeasureEntries | null>(null)
	return {
		sheetHeight,
		setSheetHeight,
		revealMap,
		mapInset,
		setMapInset,
		measureOpen,
		setMeasureOpen,
		measureEntries,
	}
}

export type PhoneSheet = ReturnType<typeof usePhoneSheet>

type MapLocate = ReturnType<typeof useMapLocate>

/** The same requests to the map, each one revealing it first. No effect on a desktop. */
export function revealingMapLocate(locate: MapLocate, revealMap: () => void): MapLocate {
	const reveal =
		<A extends unknown[]>(request: (...args: A) => void) =>
		(...args: A) => {
			revealMap()
			request(...args)
		}
	return {
		...locate,
		locatePoiOrZone: reveal(locate.locatePoiOrZone),
		showOnMap: reveal(locate.showOnMap),
		locatePoints: reveal(locate.locatePoints),
		panMapTo: reveal(locate.panMapTo),
	}
}
