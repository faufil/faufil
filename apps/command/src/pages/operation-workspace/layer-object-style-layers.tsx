import type { ExpressionSpecification } from 'maplibre-gl'
import { Layer } from 'react-map-gl/maplibre'

import {
	LABEL_PAINT,
	areaLabelLayout,
	labelFilter,
	lineLabelLayout,
} from '@/lib/layer-tree/label-layers'
import { FIXED_POINT_RADIUS } from '@/lib/layer-tree/point-size'
import { POINT_SQUARE_IMAGE } from '@/lib/layer-tree/point-square-image'

import { ObjectIconLayer } from './point-icon-layers'

const IS_POINT: ExpressionSpecification = ['==', ['geometry-type'], 'Point']
const HAS_LABEL: ExpressionSpecification = ['has', 'label']
// A point sized by an attribute is a disc; the others stay squares.
const IS_DISC: ExpressionSpecification = ['all', IS_POINT, ['has', 'radius']]
const IS_SQUARE: ExpressionSpecification = ['all', IS_POINT, ['!', ['has', 'radius']]]
const RADIUS: ExpressionSpecification = ['get', 'radius']

const SQUARE_LAYOUT = {
	'icon-image': POINT_SQUARE_IMAGE,
	'icon-allow-overlap': true,
	'icon-ignore-placement': true,
} as const

// The same layers draw the Objets twice: under the veil (no suffix, the
// ids the rest of the app already queries) and above it (`-focus`), for the
// Calque being set or drawn into.
export type ObjectLayersSuffix = '' | '-focus'

export function objectLayerIds(suffix: ObjectLayersSuffix) {
	return {
		fill: `layer-objects-fill${suffix}`,
		line: `layer-objects-line${suffix}`,
		point: `layer-objects-point${suffix}`,
		disc: `layer-objects-disc${suffix}`,
	}
}

// The clickable layers of both sets.
export const CLICKABLE_OBJECT_LAYERS = (['', '-focus'] as const).flatMap((suffix) => {
	const ids = objectLayerIds(suffix)
	return [ids.point, ids.disc, ids.fill, ids.line]
})

// A square for a point (a disc when sized by an attribute, with a white
// icon inside when its Calque gives it one), a line with
// a white edge, a tinted polygon: never a pin,
// so an Objet is not taken for a POI. A child of the Objets' GeoJSON <Source>,
// which hands its id down as `source` (only to its direct children: forwarded).
export function ObjectStyleLayers({
	suffix,
	source,
}: { suffix: ObjectLayersSuffix; source?: string }) {
	const ids = objectLayerIds(suffix)
	return (
		<>
			<Layer
				source={source}
				id={ids.fill}
				type="fill"
				filter={['==', ['geometry-type'], 'Polygon']}
				paint={{
					'fill-color': ['get', 'color'],
					'fill-opacity': ['case', ['get', 'selected'], 0.45, ['get', 'fillOpacity']],
				}}
			/>
			<Layer
				source={source}
				id={`layer-objects-casing${suffix}`}
				type="line"
				filter={['==', ['geometry-type'], 'LineString']}
				layout={{ 'line-cap': 'round', 'line-join': 'round' }}
				paint={{ 'line-color': '#ffffff', 'line-width': ['+', ['get', 'width'], 3] }}
			/>
			<Layer
				source={source}
				id={ids.line}
				type="line"
				filter={['!', IS_POINT]}
				layout={{ 'line-cap': 'round', 'line-join': 'round' }}
				paint={{
					'line-color': ['get', 'color'],
					'line-width': ['case', ['get', 'selected'], ['+', ['get', 'width'], 2], ['get', 'width']],
				}}
			/>
			{/* The large discs under the small ones, so none disappears. */}
			<Layer
				source={source}
				id={ids.disc}
				type="circle"
				filter={IS_DISC}
				layout={{ 'circle-sort-key': ['-', 0, RADIUS] }}
				paint={{
					'circle-color': ['get', 'color'],
					'circle-radius': RADIUS,
					'circle-stroke-color': ['case', ['get', 'selected'], ['get', 'color'], '#ffffff'],
					'circle-stroke-width': ['case', ['get', 'selected'], 5, 2],
				}}
			/>
			<ObjectIconLayer source={source} id={`layer-objects-icon${suffix}`} />
			<Layer
				source={source}
				id={`layer-objects-point-selected${suffix}`}
				type="symbol"
				filter={['all', IS_SQUARE, ['get', 'selected']]}
				layout={{ ...SQUARE_LAYOUT }}
				paint={{
					'icon-color': ['get', 'color'],
					'icon-halo-color': ['get', 'color'],
					'icon-halo-width': 5,
				}}
			/>
			<Layer
				source={source}
				id={ids.point}
				type="symbol"
				filter={IS_SQUARE}
				layout={{ ...SQUARE_LAYOUT }}
				paint={{
					'icon-color': ['get', 'color'],
					'icon-halo-color': '#ffffff',
					'icon-halo-width': 2,
				}}
			/>
			<Layer
				source={source}
				id={`layer-objects-label${suffix}`}
				type="symbol"
				filter={labelFilter('area', HAS_LABEL)}
				layout={areaLabelLayout(['get', 'label'], ['coalesce', RADIUS, FIXED_POINT_RADIUS])}
				paint={LABEL_PAINT}
			/>
			<Layer
				source={source}
				id={`layer-objects-label-line${suffix}`}
				type="symbol"
				filter={labelFilter('line', HAS_LABEL)}
				layout={lineLabelLayout(['get', 'label'])}
				paint={LABEL_PAINT}
			/>
		</>
	)
}
