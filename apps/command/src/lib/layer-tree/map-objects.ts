import { resolveObjectStyle } from '@faufil/domain'

import { ancestorLayerIds } from './tree'
import type { WireLayerFeature, WireLayerTree } from './types'
import { type LayerVisibilityOverrides, isShownOnMap } from './visibility'

// What the map draws of the Calque tree. A feature shows when it and
// every Calque above it are shown on this workstation (an Objet has no shared
// default, so its own entry only ever comes from a local choice).
export function visibleLayerFeatures(
	tree: WireLayerTree,
	overrides: LayerVisibilityOverrides,
): WireLayerFeature[] {
	return tree.features.filter((feature) => isShownOnMap(tree, overrides, feature.id))
}

export interface LayerFeatureStyle {
	id: string
	color: string
	strokeWidth: number
	fillOpacity: number
}

// Inherited style of each feature, feature overrides winning field by field,
// color and opacity by class of an attribute when its Calque says so.
export function resolveFeatureStyle(
	tree: WireLayerTree,
	feature: WireLayerFeature,
): LayerFeatureStyle {
	return { id: feature.id, ...resolveObjectStyle(tree.layers, feature) }
}

export type Bounds = [west: number, south: number, east: number, north: number]

function geometryPositions(feature: WireLayerFeature): [number, number][] {
	const geometry = feature.geometry
	if (geometry.type === 'Point') return [geometry.coordinates]
	if (geometry.type === 'LineString') return geometry.coordinates
	return geometry.coordinates.flat()
}

export function featuresBounds(features: WireLayerFeature[]): Bounds | null {
	let bounds: Bounds | null = null
	for (const feature of features) {
		for (const [lon, lat] of geometryPositions(feature)) {
			bounds = bounds
				? [
						Math.min(bounds[0], lon),
						Math.min(bounds[1], lat),
						Math.max(bounds[2], lon),
						Math.max(bounds[3], lat),
					]
				: [lon, lat, lon, lat]
		}
	}
	return bounds
}

// The Objets a click on a row frames: the Objet itself, or everything under a Calque.
export function featuresUnder(
	tree: WireLayerTree,
	target: { kind: 'layer' | 'feature'; id: string },
): WireLayerFeature[] {
	if (target.kind === 'feature') return tree.features.filter((feature) => feature.id === target.id)
	return tree.features.filter(
		(feature) =>
			feature.layerId === target.id || ancestorLayerIds(tree, feature.id).includes(target.id),
	)
}
