import type { ExpressionSpecification, FilterSpecification } from 'maplibre-gl'
import { Layer } from 'react-map-gl/maplibre'

import type { LinkedPointStyle } from '@/lib/layer-tree/icon-expressions'
import { ICON_GRID, POINT_ICON_PREFIX } from '@/lib/layer-tree/point-icon-image'
import { sizeSortKey } from '@/lib/layer-tree/point-size'

// The white icon drawn over a point's colored disc, for
// the Objets de calque and the Calques liés. The disc keeps its own layer, so
// the clicks, the selection ring and the sort order are unchanged.

type Radius = ExpressionSpecification | number

// The icon covers 60 % of its disc's width.
function iconLayout(image: ExpressionSpecification | string, radius: Radius) {
	return {
		'icon-image': image,
		'icon-size': ['/', ['*', radius, 1.2], ICON_GRID] as ExpressionSpecification,
		'icon-allow-overlap': true,
		'icon-ignore-placement': true,
		'symbol-sort-key': sizeSortKey(radius),
	}
}

const OBJECT_RADIUS: ExpressionSpecification = ['get', 'radius']

// An Objet's point carries its icon's name and radius (objectFeatures).
export function ObjectIconLayer({ id, source }: { id: string; source?: string }) {
	return (
		<Layer
			source={source}
			id={id}
			type="symbol"
			filter={['all', ['==', ['geometry-type'], 'Point'], ['has', 'icon'], ['has', 'radius']]}
			layout={iconLayout(['concat', POINT_ICON_PREFIX, ['get', 'icon']], OBJECT_RADIUS)}
		/>
	)
}

// A Calque lié's points pick their icon by a MapLibre expression; nothing is
// drawn when its Calque gives no icon.
export function LinkedIconLayer(props: {
	id: string
	beforeId: string | undefined
	sourceLayer: string
	point: LinkedPointStyle
}) {
	const { id, beforeId, sourceLayer, point } = props
	if (point.icon === null) return null
	const filter = ['all', ['==', ['geometry-type'], 'Point'], point.iconFilter]
	return (
		<Layer
			id={id}
			type="symbol"
			beforeId={beforeId}
			source-layer={sourceLayer}
			filter={filter as FilterSpecification}
			layout={iconLayout(point.icon, point.radius)}
		/>
	)
}
