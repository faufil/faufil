import type { PublicLegendRow } from '@/lib/layer-tree/public-legend'
import type { WireLayerTree } from '@/lib/layer-tree/types'
import { LayerLegend } from '@/pages/operation-workspace/layers-panel/layer-legend'
import { SourceLegend } from '@/pages/operation-workspace/layers-panel/source-legend'

const LEGEND_INDENT_PX = 20

// What a row of the public link's legend shows under its name: a Source's
// published legend, or a Calque's legend read from its style.
// The server never sends a Calque hidden by default, its style included.
export function PublicRowLegend({ row, tree }: { row: PublicLegendRow; tree: WireLayerTree }) {
	if (row.kind === 'tiles') {
		return <SourceLegend name={row.name} legendUrl={row.legendUrl} indent={LEGEND_INDENT_PX} />
	}
	const layer = row.kind === 'layer' ? tree.layers.find((entry) => entry.id === row.id) : undefined
	return layer ? <LayerLegend tree={tree} layer={layer} indent={LEGEND_INDENT_PX} /> : null
}
