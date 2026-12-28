import type { BetweenAssets } from './use-between-assets'
import type { MapMeasure } from './use-map-measure'

export type MeasureTab = 'distance' | 'between' // A map click adds a point only on Distance

export type MeasureTabs = {
	tab: MeasureTab
	setTab: (tab: MeasureTab) => void
	between: BetweenAssets
	table?: import('./use-between-table').BetweenTable
}

// What the panel and the map layer read: Distance, and the tabs when the map has them.
export type MeasureView = MapMeasure & Partial<MeasureTabs>
