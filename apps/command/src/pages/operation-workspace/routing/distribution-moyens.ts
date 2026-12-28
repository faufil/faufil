import type { OperationWorkspaceValue } from '../workspace-context'
import type { MoyenInput } from './moyen-rows'

// The Moyens « Nouveau routage » lists, from the workspace. `only` keeps those Moyens
// alone (the selection bar's « Nouveau routage avec ces moyens »).
export function distributionMoyens(
	ws: Pick<OperationWorkspaceValue, 'assets' | 'statuses' | 'assetTypes'>,
	only?: ReadonlySet<string>,
): MoyenInput[] {
	return (ws.assets ?? [])
		.filter((asset) => !only || only.has(asset.id))
		.map((asset) => {
			const status = ws.statuses?.find((candidate) => candidate.id === asset.statusId)
			return {
				id: asset.id,
				name: asset.name,
				profile: ws.assetTypes?.find((type) => type.id === asset.assetTypeId)?.profile,
				teamId: asset.teamId,
				statusId: asset.statusId,
				statusCode: status?.code ?? null,
				statusLabel: status?.label ?? '',
			}
		})
}

// Who may open « Nouveau routage »: the Routage tab's own rule.
export function canOpenDistribution(
	ws: Pick<OperationWorkspaceValue, 'canManageOps' | 'isReadOnlyViewer' | 'readOnly' | 'operation'>,
): boolean {
	return (
		ws.canManageOps && !ws.isReadOnlyViewer && !ws.readOnly && ws.operation?.status !== 'CLOSED'
	)
}
