import { useQuery } from '@tanstack/react-query'
import { ExternalLink } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type LayerRow, buildLayerRows } from '@/lib/layer-tree/tree'
import type { WireLayerTree } from '@/lib/layer-tree/types'
import {
	type LayerVisibilityOverrides,
	defaultVisibleOfItem,
	isShownHere,
	layerCheckState,
} from '@/lib/layer-tree/visibility'
import { useTRPC } from '@/lib/trpc'

import { TreeRow } from './map-layers-tree-row'
import { OperationTabLink } from './operation-tab-link'
import { useOptionalOperationWorkspace } from './workspace-context'

function rowCheckState(tree: WireLayerTree, overrides: LayerVisibilityOverrides, row: LayerRow) {
	if (row.kind === 'layer') return layerCheckState(tree, overrides, row.id)
	return isShownHere(overrides, row.id, defaultVisibleOfItem(tree, row.id))
		? 'checked'
		: 'unchecked'
}

interface MapLayersTreeSectionViewProps {
	tree: WireLayerTree
	overrides: LayerVisibilityOverrides
	onToggle: (id: string, defaultVisible: boolean) => void
	operationId: string // « Gérer les calques » links to the Calques tab
}

// The floating window of the map's Calques button, shown from any tab but Calques: it
// shares the tab's tree, boxes and rules (a box is « afficher sur ma carte », unchecking a
// Calque greys its content), the same legends. Everything else goes through the tab.
export function MapLayersTreeSectionView({
	tree,
	overrides,
	onToggle,
	operationId,
}: MapLayersTreeSectionViewProps) {
	const { t } = useTranslation()
	const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(
		() => new Set(tree.layers.filter((layer) => layer.parentLayerId === null).map((l) => l.id)),
	)
	const rows = useMemo(() => buildLayerRows(tree, { expandedIds }), [tree, expandedIds])

	function toggleExpand(layerId: string) {
		setExpandedIds((current) => {
			const next = new Set(current)
			if (!next.delete(layerId)) next.add(layerId)
			return next
		})
	}

	return (
		<div className="flex flex-col gap-2" data-testid="map-layers-tree-section">
			{rows.length > 0 && (
				<div role="tree" className="flex max-h-72 flex-col overflow-y-auto">
					{rows.map((row) => (
						<TreeRow
							key={row.id}
							row={row}
							tree={tree}
							state={rowCheckState(tree, overrides, row)}
							onToggle={() => onToggle(row.id, defaultVisibleOfItem(tree, row.id))}
							onToggleExpand={() => toggleExpand(row.id)}
						/>
					))}
				</div>
			)}
			<OperationTabLink
				operationId={operationId}
				tab="calques"
				className="flex w-fit items-center gap-1.5 text-sm text-primary underline"
			>
				<ExternalLink className="size-4" />
				{t('workspace.layersPanel.mapControl.manage')}
			</OperationTabLink>
		</div>
	)
}

// Connected to the workspace and its local choices.
export function MapLayersTreeSection({ operationId }: { operationId: string }) {
	const trpc = useTRPC()
	const workspace = useOptionalOperationWorkspace()
	const { data: tree } = useQuery(trpc.layer.tree.queryOptions({ operationId }))
	if (!tree || !workspace) return null
	const { layerWorkspace } = workspace
	return (
		<MapLayersTreeSectionView
			tree={tree}
			overrides={layerWorkspace.visibilityOverrides}
			onToggle={layerWorkspace.toggleLocalVisibility}
			operationId={operationId}
		/>
	)
}
