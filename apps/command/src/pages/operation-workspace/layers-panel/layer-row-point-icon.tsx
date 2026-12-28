import { objectPointIcon, resolveStyleRule } from '@faufil/domain'
import type { ReactNode } from 'react'

import { ICON_COMPONENTS } from '@/components/icon-components'
import type { LayerRow } from '@/lib/layer-tree/tree'
import type { WireLayerTree as LayerTree } from '@/lib/layer-tree/types'

// The row of a point whose Calque gives it an icon: the white icon in
// its colored disc, as on the map. Any other row keeps `fallback`.
export function PointRowIcon(props: {
	row: LayerRow
	tree: LayerTree
	color: string
	fallback: ReactNode
}) {
	const { row, tree, color, fallback } = props
	if (row.kind !== 'feature' || row.feature.geometry.type !== 'Point') return fallback
	const rule = resolveStyleRule(tree.layers, row.feature.layerId, 'icon')
	const icon = objectPointIcon(rule, row.feature.properties)
	if (!icon) return fallback
	const Icon = ICON_COMPONENTS[icon]
	return (
		<span
			aria-hidden="true"
			data-icon={icon}
			className="flex size-4 shrink-0 items-center justify-center rounded-full"
			style={{ backgroundColor: color }}
		>
			<Icon className="size-2.5 text-white" strokeWidth={3} />
		</span>
	)
}
