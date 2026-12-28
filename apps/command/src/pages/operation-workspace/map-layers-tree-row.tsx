import { ChevronDown, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { rowName } from '@/lib/layer-tree/row-name'
import type { LayerRow } from '@/lib/layer-tree/tree'
import type { WireLayerTree } from '@/lib/layer-tree/types'
import type { layerCheckState } from '@/lib/layer-tree/visibility'

import { LayerCheckBox } from './layers-panel/layer-check-box'
import { LayerRowLegend } from './layers-panel/layer-legend'
import { SourceLegend } from './layers-panel/source-legend'

// One row of the map's Calques window, with the source's legend
// under it, or a Calque's.
export function TreeRow({
	row,
	tree,
	state,
	onToggle,
	onToggleExpand,
}: {
	row: LayerRow
	tree: WireLayerTree
	state: ReturnType<typeof layerCheckState>
	onToggle: () => void
	onToggleExpand: () => void
}) {
	const name = rowName(row)
	return (
		<>
			<TreeRowLine
				row={row}
				name={name}
				state={state}
				onToggle={onToggle}
				onToggleExpand={onToggleExpand}
			/>
			<LayerRowLegend row={row} tree={tree} indent={row.depth * 14 + 38} />
			{row.kind === 'source' && (
				<SourceLegend name={name} legendUrl={row.source.legendUrl} indent={row.depth * 14 + 38} />
			)}
		</>
	)
}

function TreeRowLine({
	row,
	name,
	state,
	onToggle,
	onToggleExpand,
}: {
	row: LayerRow
	name: string
	state: ReturnType<typeof layerCheckState>
	onToggle: () => void
	onToggleExpand: () => void
}) {
	const { t } = useTranslation()
	return (
		<div
			role="treeitem"
			aria-selected={false}
			aria-level={row.depth + 1}
			className="flex h-8 items-center gap-1.5 text-sm"
			style={{ paddingLeft: row.depth * 14 }}
		>
			{row.kind === 'layer' && row.expandable ? (
				<button
					type="button"
					aria-label={t(
						row.expanded
							? 'workspace.layersPanel.row.collapse'
							: 'workspace.layersPanel.row.expand',
						{ name },
					)}
					className="flex size-4 shrink-0 items-center justify-center text-muted-foreground"
					onClick={onToggleExpand}
				>
					{row.expanded ? (
						<ChevronDown className="size-3.5" />
					) : (
						<ChevronRight className="size-3.5" />
					)}
				</button>
			) : (
				<span className="size-4 shrink-0" />
			)}
			<LayerCheckBox
				state={state}
				label={t(
					state === 'unchecked'
						? 'workspace.layersPanel.row.showHere'
						: 'workspace.layersPanel.row.hideHere',
					{ name },
				)}
				onChange={onToggle}
			/>
			<span className="flex-1 truncate">{name}</span>
		</div>
	)
}
