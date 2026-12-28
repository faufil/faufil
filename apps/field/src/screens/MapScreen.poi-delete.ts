import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { runLiaisonGatedAction } from '../lib/mutation-liaison-feedback'
import { useTRPC } from '../lib/trpc'

// The POI deletion mutation used to fire with no offline guard at all: react-query's
// default `networkMode: 'online'` pauses it instead of failing while the Liaison is lost, so
// it sits `isPending` until the Liaison returns and then executes silently — the confirm sheet
// had long since been dismissed, leaving the field User unaware the POI they thought they'd
// kept was gone. Same two-key shape as ChangeAssetSheet/PendingInvitationsSection's own use of
// `runLiaisonGatedAction`.
const POI_DELETE_FEEDBACK_KEYS = {
	offline: 'field.poiDelete.offlineCannotDelete',
	failed: 'field.poiDelete.failed',
}

interface PoiDeletionInputs {
	poiQueryKey: QueryKey
	offline: boolean
	deletingPoiId: string | null
	setDeletingPoiId: (id: string | null) => void
}

// The confirm sheet's mutation, its feedback, and the three gestures around it.
export function usePoiDeletion({
	poiQueryKey,
	offline,
	deletingPoiId,
	setDeletingPoiId,
}: PoiDeletionInputs) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [feedbackKey, setFeedbackKey] = useState<string | null>(null)
	const deletePoi = useMutation(
		trpc.poi.delete.mutationOptions({
			onSuccess: () => {
				// The removal also broadcasts (emitPoiDeleted) so every team's map
				// drops it live; this local invalidation covers this device immediately.
				queryClient.invalidateQueries({ queryKey: poiQueryKey })
				setDeletingPoiId(null)
			},
		}),
	)
	return {
		isPending: deletePoi.isPending,
		feedbackKey,
		ask(poiId: string) {
			setDeletingPoiId(poiId)
			setFeedbackKey(null)
		},
		confirm() {
			if (!deletingPoiId) return
			runLiaisonGatedAction(offline, POI_DELETE_FEEDBACK_KEYS, setFeedbackKey, (onError) =>
				deletePoi.mutate({ id: deletingPoiId }, { onError }),
			)
		},
		cancel() {
			setDeletingPoiId(null)
			setFeedbackKey(null)
		},
	}
}
