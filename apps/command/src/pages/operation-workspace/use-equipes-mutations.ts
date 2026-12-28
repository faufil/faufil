import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'

import type { ArchiveTemporaryAssetCandidate } from './archive-temporary-asset-dialog'
import { handleTemporaryAssetCleanup } from './equipes-panel-parts'
import { useEquipesRealtime } from './use-equipes-realtime'

// The Pilotage panel's writes and the queries each one refreshes, moved out of
// equipes-panel.tsx. The props come from the parent's own queries, so an
// invalidation is what refreshes what's rendered.
export function useEquipesMutations({
	operationId,
	onAssigned,
	onArchiveSuggested,
}: {
	operationId: string
	// The Moyen that just received someone: its crew opens.
	onAssigned: (assetId: string) => void
	onArchiveSuggested: (candidate: ArchiveTemporaryAssetCandidate) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidateAssets = useInvalidateOnSuccess(trpc.asset.list.queryKey({ operationId }))
	const invalidateAssignments = useInvalidateOnSuccess(
		trpc.assignment.listActive.queryKey({ operationId }),
	)
	const invalidateTeams = useInvalidateOnSuccess(trpc.team.list.queryKey({ operationId }))
	const invalidateActivePoiAssignments = useInvalidateOnSuccess(
		trpc.poiAssignment.listActive.queryKey({ operationId }),
	)
	const invalidatePoiAssignmentRoutes = useInvalidateOnSuccess(
		trpc.poiAssignment.listRoutes.queryKey({ operationId }),
	)

	useEquipesRealtime({ operationId, invalidateAssets, invalidateTeams, invalidateAssignments })

	const updateAsset = useMutation(
		trpc.asset.update.mutationOptions({ onSuccess: invalidateAssets }),
	)
	// Reordering Team boxes / a Team's Moyens.
	const reorderTeams = useMutation(
		trpc.team.reorder.mutationOptions({ onSuccess: invalidateTeams }),
	)
	const reorderAssets = useMutation(
		trpc.asset.reorder.mutationOptions({ onSuccess: invalidateAssets }),
	)
	const assign = useMutation(
		trpc.assignment.assign.mutationOptions({
			onSuccess: (assignment) => {
				invalidateAssignments()
				onAssigned(assignment.assetId)
				// The User may have vacated a temporary Moyen: refresh if the server
				// deleted it, offer to archive it if it carries History.
				handleTemporaryAssetCleanup(assignment.temporaryAssetCleanup, {
					onDeleted: invalidateAssets,
					onArchiveSuggested,
				})
			},
		}),
	)
	// Dropping a User onto a "sans équipe" or "ajouter à l'équipe" zone creates a
	// `temporary` personal Asset and assigns them: both rosters are invalidated.
	const createTemporaryAssetForUser = useMutation(
		trpc.assignment.createTemporaryAssetForUser.mutationOptions({
			onSuccess: (assignment) => {
				invalidateAssets()
				invalidateAssignments()
				onAssigned(assignment.assetId)
			},
		}),
	)
	const unassign = useMutation(
		trpc.assignment.unassign.mutationOptions({ onSuccess: invalidateAssignments }),
	)
	// Recall a Moyen from its destination (`poiAssignment.unassign`, not the crew's
	// `unassign` above). Immediate, toast-confirmed; the server logs it and emits the event.
	// It drops the assignment pill and the dispatch progress bar.
	const recallDestination = useMutation(
		trpc.poiAssignment.unassign.mutationOptions({
			onSuccess: () => {
				invalidateActivePoiAssignments()
				invalidatePoiAssignmentRoutes()
				toast.success(t('workspace.equipes.recallDestinationDone'))
			},
		}),
	)

	return {
		updateAsset,
		reorderTeams,
		reorderAssets,
		assign,
		createTemporaryAssetForUser,
		unassign,
		recallDestination,
	}
}
