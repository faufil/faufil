import type { WireLayerTree } from '@/lib/layer-tree/types'

// The line under a Calque's name on a phone (maquette 12): « 3 lignes », « 9 points »,
// or « 4 éléments » once its Objets mix kinds or it holds sub-Calques or images. Only what sits
// directly in the Calque: its sub-Calques have their own line.
export type LayerSummaryKey = 'points' | 'lines' | 'polygons' | 'items' | 'empty'

const KEY_OF_GEOMETRY = { Point: 'points', LineString: 'lines', Polygon: 'polygons' } as const

export function layerSummary(
	tree: Pick<WireLayerTree, 'layers' | 'features' | 'sources'>,
	layerId: string,
): { key: LayerSummaryKey; count: number } {
	const features = tree.features.filter((feature) => feature.layerId === layerId)
	const children =
		tree.layers.filter((layer) => layer.parentLayerId === layerId).length +
		tree.sources.filter((source) => source.layerId === layerId).length
	const kinds = new Set(features.map((feature) => feature.geometry.type))
	const count = features.length + children
	if (count === 0) return { key: 'empty', count }
	const [only] = kinds
	if (children === 0 && kinds.size === 1 && only) return { key: KEY_OF_GEOMETRY[only], count }
	return { key: 'items', count }
}
