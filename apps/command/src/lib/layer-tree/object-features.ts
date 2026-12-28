import { type IconName, featureLabel, objectPointMarker, resolveStyleRule } from '@faufil/domain'

import { resolveFeatureStyle, visibleLayerFeatures } from './map-objects'
import type { WireLayerFeature, WireLayerTree } from './types'
import type { LayerVisibilityOverrides } from './visibility'

export interface ObjectFeatureProperties {
	id: string
	name: string
	color: string
	width: number
	fillOpacity: number
	selected: boolean
	// Absent = no label (rule « Aucune », or no value for the attribute).
	label?: string
	// A point sized by an attribute, drawn as a disc; absent = a square.
	radius?: number
	// The white icon inside the disc; absent = none.
	icon?: IconName
}

export interface ObjectFeature {
	type: 'Feature'
	geometry: WireLayerFeature['geometry']
	properties: ObjectFeatureProperties
}

// The Objets de calque the map draws, points included, each with
// its inherited style and the label its Calque's rule gives it.
export function objectFeatures(
	tree: WireLayerTree,
	overrides: LayerVisibilityOverrides,
	options: { selectedId: string | null; hiddenId: string | null },
): ObjectFeature[] {
	return visibleLayerFeatures(tree, overrides)
		.filter((feature) => feature.id !== options.hiddenId)
		.map((feature) => {
			const style = resolveFeatureStyle(tree, feature)
			const label = featureLabel(resolveStyleRule(tree.layers, feature.layerId, 'label'), feature)
			const { radius, icon } =
				feature.geometry.type === 'Point'
					? objectPointMarker(
							{
								size: resolveStyleRule(tree.layers, feature.layerId, 'size'),
								icon: resolveStyleRule(tree.layers, feature.layerId, 'icon'),
							},
							feature.properties,
						)
					: { radius: null, icon: null }
			return {
				type: 'Feature',
				geometry: feature.geometry,
				properties: {
					id: feature.id,
					name: feature.name,
					color: style.color,
					width: style.strokeWidth,
					fillOpacity: style.fillOpacity / 100,
					selected: feature.id === options.selectedId,
					...(label === null ? {} : { label }),
					...(radius === null ? {} : { radius }),
					...(icon === null ? {} : { icon }),
				},
			}
		})
}
