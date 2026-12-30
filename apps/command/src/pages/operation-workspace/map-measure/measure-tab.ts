import type { RefObject } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import type { AimCandidate } from './measure-aim'
import type { BetweenAssets } from './use-between-assets'
import type { MapMeasure } from './use-map-measure'

export type MeasureTab = 'distance' | 'between' | 'access' // A map click adds a point only on Distance

export type MeasureTabs = {
	tab: MeasureTab
	setTab: (tab: MeasureTab) => void
	between: BetweenAssets
	table?: import('./use-between-table').BetweenTable
	access?: import('./use-access-areas').AccessAreas
	// Below 768 px: the phone's panel and viseur, what the viseur snaps to.
	phone?: boolean
	mapRef?: RefObject<MapRef | null>
	aim?: AimCandidate[]
}

export type MeasureView = MapMeasure & Partial<MeasureTabs> // Distance, and the tabs if the map has them
