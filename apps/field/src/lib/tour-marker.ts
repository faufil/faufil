import type {
	CircleLayerProps,
	LayerProps,
	SymbolLayerProps,
} from '@maplibre/maplibre-react-native'

import { mapColors } from '../theme/map-colors'
import { MARKER_BACKGROUND_STROKE_WIDTH, type MarkerFeatureProperties } from './marker-feature'

// A POI of the crew's own Tournée shows its rank in place of its Type's icon, on a
// chip edged in its Type's color; the one driven to is filled. Its name and its danger sign
// stay. Added onto the marker collection, so clustering and taps are the markers' own.

export interface TourMark {
	rank: number
	// The POI driven to (the Dépêche in progress).
	current: boolean
	// The POI Type's color: a dispatched POI is amber otherwise, here it keeps its Type's.
	color: string
}

export type TourMarks = ReadonlyMap<string, TourMark>

export type TourMarkedProperties = MarkerFeatureProperties & {
	tourRank?: string
	tourCurrent?: boolean
}

type Collection = GeoJSON.FeatureCollection<GeoJSON.Point, MarkerFeatureProperties>

// `TourMarkedProperties` only adds optional fields: the result still reads as a `Collection`.
export function withTourMarks(collection: Collection, marks: TourMarks): Collection {
	if (marks.size === 0) return collection
	return {
		...collection,
		features: collection.features.map((feature) => {
			const { kind, poiId } = feature.properties
			const mark = kind === 'poi' && poiId ? marks.get(poiId) : undefined
			if (!mark) return feature
			const properties = { ...feature.properties, iconColor: mark.color }
			const marked: TourMarkedProperties = {
				...properties,
				tourRank: String(mark.rank),
				tourCurrent: mark.current,
			}
			return { ...feature, properties: marked }
		}),
	}
}

type SpecLayer<T extends LayerProps> = Exclude<Extract<LayerProps, { type: T['type'] }>, T>
type ChipPaint = NonNullable<SpecLayer<CircleLayerProps>['paint']>

export const TOUR_MARKER = {
	// The chip behind the icon: filled for the POI driven to, a thicker edge for every rank.
	chipColor: [
		'case',
		['==', ['get', 'tourCurrent'], true],
		['get', 'iconColor'],
		mapColors.symbolWhite,
	] satisfies ChipPaint['circle-color'],
	chipStrokeWidth: [
		'case',
		['has', 'tourRank'],
		2.5,
		MARKER_BACKGROUND_STROKE_WIDTH,
	] satisfies ChipPaint['circle-stroke-width'],
	// The Type's icon, on every marker but a ranked one.
	iconFilter: [
		'all',
		['!', ['has', 'point_count']],
		['!', ['has', 'tourRank']],
	] satisfies SpecLayer<SymbolLayerProps>['filter'],
	// In the label source (MapScreen.LabelLayers.tsx): without fonts the chip stays, empty.
	rankLayer: {
		id: 'poi-tour-rank-layer',
		type: 'symbol',
		filter: ['all', ['!', ['has', 'point_count']], ['has', 'tourRank']],
		layout: {
			'text-field': ['get', 'tourRank'],
			'text-font': ['Noto Sans Bold'],
			'text-size': 14,
			'text-allow-overlap': true,
			'text-ignore-placement': true,
		},
		paint: {
			'text-color': [
				'case',
				['==', ['get', 'tourCurrent'], true],
				mapColors.symbolWhite,
				['get', 'iconColor'],
			],
		},
	} satisfies SpecLayer<SymbolLayerProps>,
}
