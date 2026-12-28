import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'

import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { useOperationWorkspace } from '../workspace-context'
import { LayerDrawBanner } from './layer-draw-banner'
import { LayerFeatureSheet } from './layer-feature-sheet'
import { LayersPanel } from './layers-panel'
import { LinkedLayerSheet } from './linked/linked-layer-sheet'
import { useLayerLinks } from './linked/use-layer-links'
import { useLayerMutations } from './use-layer-mutations'

// The layer tree tab. Write access is the Operation's Admin
// or Éditeur (`canManageOps`), whatever their Organization; the catalog stays
// Admin. Same 340px left rail as the other map tabs (see operation-tabs.tsx).
// While an Objet is selected its sheet takes the rail (the tree stays
// mounted underneath, so its open branches and search are still there on return).
export function OperationCalquesTab() {
	const ws = useOperationWorkspace()
	const trpc = useTRPC()
	const { layerWorkspace } = ws
	const {
		setCalquesTabOpen,
		setCalquesPanelCollapsed,
		calquesPanelCollapsed,
		setDrawTool,
		setEditingShapeId,
		selectedLayerItemId,
	} = layerWorkspace
	const canEdit = ws.canManageOps && !ws.readOnly
	const { data: tree } = useQuery(trpc.layer.tree.queryOptions({ operationId: ws.operationId }))
	const mutations = useLayerMutations(ws.operationId)
	const links = useLayerLinks(ws.operationId)

	// The map shows its drawing toolbar while this tab is open; leaving ends a drawing or edit.
	useEffect(() => {
		setCalquesTabOpen(true)
		return () => {
			setCalquesTabOpen(false)
			setCalquesPanelCollapsed(false)
			setDrawTool(null)
			setEditingShapeId(null)
		}
	}, [setCalquesTabOpen, setCalquesPanelCollapsed, setDrawTool, setEditingShapeId])

	const selectedFeature = tree?.features.find((feature) => feature.id === selectedLayerItemId)
	// A Calque lié has a sheet of its own (maquette 7) instead of the Objet's.
	const selectedLink = selectedLayerItemId ? links.get(selectedLayerItemId) : undefined
	const selectedLinkedLayer = selectedLink
		? tree?.layers.find((layer) => layer.id === selectedLink.layerId)
		: undefined
	const sheetOpen = !!selectedFeature || !!selectedLinkedLayer

	return (
		<div
			className={cn(
				'w-[340px] shrink-0 flex-col overflow-hidden border-r',
				calquesPanelCollapsed ? 'hidden' : 'flex',
			)}
		>
			{selectedFeature && tree && (
				<LayerFeatureSheet
					key={selectedFeature.id}
					operationId={ws.operationId}
					feature={selectedFeature}
					tree={tree}
					canEdit={canEdit}
					mutations={mutations}
					members={ws.members}
					poiTypes={ws.poiTypes ?? []}
					zoneTypes={ws.zoneTypes ?? []}
					layerWorkspace={layerWorkspace}
					onLocate={ws.locatePoiOrZone}
				/>
			)}
			{selectedLink && selectedLinkedLayer && (
				<LinkedLayerSheet
					operationId={ws.operationId}
					layer={selectedLinkedLayer}
					link={selectedLink}
					canEdit={canEdit}
					authorName={
						ws.members?.find((member) => member.userId === selectedLinkedLayer.createdByUserId)
							?.userName
					}
					mutations={mutations}
					onBack={() => layerWorkspace.selectLayerItem(null)}
				/>
			)}
			<div className={cn('min-h-0 flex-1 flex-col', sheetOpen ? 'hidden' : 'flex')}>
				{canEdit && (
					<LayerDrawBanner operationId={ws.operationId} layerWorkspace={layerWorkspace} />
				)}
				<div className="min-h-0 flex-1">
					<LayersPanel
						operationId={ws.operationId}
						canEdit={canEdit}
						isOperationAdmin={ws.isOperationAdmin && !ws.readOnly}
						perimeter={ws.operation?.perimeter}
						poiTypes={ws.poiTypes ?? []}
						zoneTypes={ws.zoneTypes ?? []}
						layerWorkspace={layerWorkspace}
						linksByLayerId={links}
						onLocate={ws.locatePoiOrZone}
					/>
				</div>
			</div>
		</div>
	)
}
