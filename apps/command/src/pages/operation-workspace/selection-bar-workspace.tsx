import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ComponentType, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'

import { useGroupMessage } from './group-message-action'
import { DistributionDialog } from './routing/distribution-dialog'
import { canOpenDistribution, distributionMoyens } from './routing/distribution-moyens'
import { SelectionBarActions, type SelectionBarActionsProps } from './selection-bar-actions'
import { type BulkAction, type BulkRun, type BulkSkipReason, runBulk } from './selection-bulk'
import { invalidatedBy } from './selection-bulk-keys'
import { toastBulkReport } from './selection-bulk-report'
import type { OperationWorkspaceValue } from './workspace-context'

// Each Moyen's call reports its own failure in the grouped report: no toast per call.
const QUIET = { meta: { suppressErrorToast: true } }

// Wires the grouped actions to the existing mutations, called
// Moyen by Moyen, in parallel. The selection stays as it was, to chain actions.
export function WorkspaceSelectionActions({
	ws,
	selectedAssetIds,
	Actions = SelectionBarActions,
	folds,
}: {
	ws: OperationWorkspaceValue
	selectedAssetIds: Set<string>
	Actions?: ComponentType<SelectionBarActionsProps> // The phone's bar lays them out
	folds?: SelectionBarActionsProps['folds'] // What has no room in the bar
}) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const input = { operationId: ws.operationId }
	const activePoiAssignments =
		useQuery(trpc.poiAssignment.listActive.queryOptions(input)).data ?? []
	const { data: positions = [] } = useQuery(trpc.position.listCurrent.queryOptions(input))
	const { data: tours = [] } = useQuery(trpc.tour.list.queryOptions(input))
	const updateAsset = useMutation(trpc.asset.update.mutationOptions(QUIET))
	const recall = useMutation(trpc.poiAssignment.unassign.mutationOptions(QUIET))
	// The Moyens « Nouveau routage » opened with, frozen: null while it is closed.
	const [routing, setRouting] = useState<ReadonlySet<string> | null>(null)

	const ids = [...selectedAssetIds]
	const dispatchOf = new Map(activePoiAssignments.map((a) => [a.assetId, a.id]))
	const located = positions.filter((p) => selectedAssetIds.has(p.assetId))
	const nameOf = (assetId: string) => ws.assets?.find((a) => a.id === assetId)?.name ?? assetId

	async function bulk(action: BulkAction, run: BulkRun, assetIds = ids, skip?: BulkSkipReason) {
		const report = await runBulk(assetIds, run, skip)
		for (const queryKey of invalidatedBy(trpc, input, action))
			queryClient.invalidateQueries({ queryKey })
		toastBulkReport(t, i18n.language, action, report, nameOf)
	}
	const message = useGroupMessage(ws, ids, nameOf, (to, run) =>
		bulk('message', run, to, 'notWritable'),
	)

	const frame = () => {
		const [only] = located
		if (located.length === 1 && only) ws.showOnMap(only.assetId, only)
		else ws.locatePoints(located.map((p) => ({ lat: p.lat, lon: p.lon })))
	}
	const canMove = ws.canManageOps && !ws.isReadOnlyViewer

	return (
		<>
			<Actions
				count={ids.length}
				statuses={(ws.statuses ?? []).map((s) => ({ ...s, code: s.code ?? null }))}
				outOfServiceNeedsConfirm={tours.some(
					(tour) => selectedAssetIds.has(tour.assetId) && tour.stops.length > 0,
				)}
				onSetStatus={(statusId) =>
					bulk('status', (id) => updateAsset.mutateAsync({ id, statusId }))
				}
				recallCount={ids.filter((id) => dispatchOf.has(id)).length}
				onRecall={() =>
					bulk('recall', (assetId) => {
						const dispatchId = dispatchOf.get(assetId)
						return dispatchId ? recall.mutateAsync({ id: dispatchId }) : false
					})
				}
				onFrame={located.length > 0 ? frame : null}
				teams={canMove ? (ws.teams ?? []) : null}
				onMoveToTeam={(teamId) => bulk('team', (id) => updateAsset.mutateAsync({ id, teamId }))}
				onNewRouting={canOpenDistribution(ws) ? () => setRouting(new Set(ids)) : null}
				{...{ folds, messageCount: message.writableCount, onMessage: message.onOpen }}
			/>
			{message.dialog}
			{routing && (
				<DistributionDialog
					operationId={ws.operationId}
					moyens={distributionMoyens(ws, routing)}
					teams={ws.teams ?? []}
					poiTypes={ws.poiTypes ?? []}
					onClose={() => setRouting(null)}
				/>
			)}
		</>
	)
}
