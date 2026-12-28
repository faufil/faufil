import { useState } from 'react'

import { RoutingPanelFor } from '../phone/phone-routing-panel'
import { useOperationWorkspace } from '../workspace-context'
import { DistributionDialog } from './distribution-dialog'
import { canOpenDistribution, distributionMoyens } from './distribution-moyens'

export function OperationRoutingTab() {
	const ws = useOperationWorkspace()
	const canManage = canOpenDistribution(ws)
	// Null while « Nouveau routage » is closed.
	const [distribution, setDistribution] = useState<{ assetId?: string } | null>(null)
	return (
		<div className="w-[340px] shrink-0 overflow-hidden border-r">
			<RoutingPanelFor
				operationId={ws.operationId}
				assets={(ws.assets ?? []).map((asset) => ({
					id: asset.id,
					name: asset.name,
					paused: ws.statuses?.some(
						(status) => status.id === asset.statusId && status.code === 'unavailable',
					),
				}))}
				canManage={canManage}
				onNewRouting={(assetId) => setDistribution({ assetId })}
				onCenter={ws.locatePoints}
			/>
			{canManage && distribution && (
				<DistributionDialog
					operationId={ws.operationId}
					assetId={distribution.assetId}
					moyens={distributionMoyens(ws)}
					teams={ws.teams ?? []}
					poiTypes={ws.poiTypes ?? []}
					onClose={() => setDistribution(null)}
				/>
			)}
		</div>
	)
}
