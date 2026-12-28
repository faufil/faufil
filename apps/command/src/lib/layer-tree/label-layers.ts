import { type LabelRule, NAME_ATTRIBUTE_KEYS } from '@faufil/domain'
import type {
	DataDrivenPropertyValueSpecification,
	ExpressionSpecification,
	FilterSpecification,
	SymbolLayerSpecification,
} from 'maplibre-gl'

import { FIXED_POINT_RADIUS, pointLabelOffset } from './point-size'

// The label of an Objet de calque or of a Calque lié: a
// haloed text under a point, at the center of a polygon, along a line.
// MapLibre hides the labels that would overlap and shows them again on zoom.

// A font both the vector basemaps and the glyphs given to the raster ones carry.
export const LABEL_FONT = ['Noto Sans Regular']

const IS_LINE: ExpressionSpecification = [
	'match',
	['geometry-type'],
	['LineString', 'MultiLineString'],
	true,
	false,
]
const IS_POINT: ExpressionSpecification = [
	'match',
	['geometry-type'],
	['Point', 'MultiPoint'],
	true,
	false,
]

export const LABEL_PAINT: SymbolLayerSpecification['paint'] = {
	'text-color': '#1f2937',
	'text-halo-color': '#ffffff',
	'text-halo-width': 1.5,
}

type Layout = NonNullable<SymbolLayerSpecification['layout']>

// Points and polygons: under the point, at the polygon's visual center.
// `radius` is the points' radius in px, a value or a per-object expression.
export function areaLabelLayout(
	textField: DataDrivenPropertyValueSpecification<string>,
	radius: ExpressionSpecification | number = FIXED_POINT_RADIUS,
): Layout {
	return {
		'text-field': textField,
		'text-font': LABEL_FONT,
		'text-size': 12,
		'text-max-width': 10,
		'text-anchor': ['case', IS_POINT, 'top', 'center'],
		'text-offset': ['case', IS_POINT, pointLabelOffset(radius), ['literal', [0, 0]]],
	}
}

// Lines: the text follows the line.
export function lineLabelLayout(textField: DataDrivenPropertyValueSpecification<string>): Layout {
	return {
		'text-field': textField,
		'text-font': LABEL_FONT,
		'text-size': 12,
		'symbol-placement': 'line',
		'text-max-angle': 30,
	}
}

export function labelFilter(kind: 'area' | 'line', hasLabel: ExpressionSpecification) {
	const shape = kind === 'line' ? IS_LINE : ['!', IS_LINE]
	return ['all', shape, hasLabel] as FilterSpecification
}

// The text of a Calque lié's feature under `rule`, read from its tile
// properties; « Nom » is the first of the usual name attributes it carries.
export function linkedLabelField(rule: LabelRule): ExpressionSpecification | null {
	if (rule.mode === 'none') return null
	const read: ExpressionSpecification =
		rule.mode === 'attribute'
			? ['get', rule.attribute]
			: ['coalesce', ...NAME_ATTRIBUTE_KEYS.map((key): ExpressionSpecification => ['get', key])]
	return ['to-string', ['coalesce', read, '']]
}
