import { generateId } from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { runLiaisonGatedAction } from '../lib/mutation-liaison-feedback'
import { genericFailureMessageKey } from '../lib/poi-outbox-drain'
import { useTRPC } from '../lib/trpc'
import type { FieldOutboxApi } from './useFieldOutbox'
import { useTourRefresh } from './useTourRefresh'

const FEEDBACK_KEYS = {
	offline: 'field.tour.offlineRefused',
	failed: 'field.tour.failed',
}

interface Props {
	operationId: string
	// Liaison lost: gestures are refused with a clear message, not queued (a Tournée
	// edited offline would come back stale against the PC's own edits). « Naviguer » aside.
	offline: boolean
	// « Naviguer » goes through the outbox: where to, from which Dépêche.
	outbox?: Pick<FieldOutboxApi, 'submit'>
	advanceTo?: { poiId: string; fromDispatchId?: string | null } | null
	headId?: string | null // the Dépêche in progress: navigation follows once a new one shows
	onAdvanced?: () => void
	// Each refusal as it happens, even the same one twice (the map toasts it).
	onRefused?: (feedbackKey: string) => void
}

export interface TourGestures {
	advance: (assetId: string) => void
	addStop: (assetId: string, poiId: string) => void
	removeStop: (stopId: string) => void
	// « Retirer de ma tournée » on the POI in progress: ends its Dépêche.
	removeHead: (dispatchId: string) => void
	reorder: (assetId: string, stopIds: string[]) => void
	// An i18n key (refusal), or null.
	feedbackKey: string | null
	busy: boolean
}

// The crew's gestures on its Tournée: « Naviguer » through the outbox,
// the others plain mutations behind the Liaison check (`runLiaisonGatedAction`).
export function useTourGestures(props: Props): TourGestures {
	const { operationId, offline, outbox, advanceTo, headId = null, onAdvanced, onRefused } = props
	const trpc = useTRPC()
	const { refreshTour, refreshDispatch } = useTourRefresh(operationId)
	const [feedbackKey, setFeedbackKey] = useState<string | null>(null)

	// Navigation restarts once the new destination is in, not before: the map would
	// otherwise navigate toward the point just left.
	const [advancedFrom, setAdvancedFrom] = useState<{ head: string | null; poiId: string } | null>(
		null,
	)
	const advancing = useRef(false) // a second tap before the next render
	const settle = () => {
		advancing.current = false
		setAdvancedFrom(null)
	}
	const nextPoiId = advanceTo?.poiId
	// biome-ignore lint/correctness/useExhaustiveDependencies: `settle` only touches a ref and a setter.
	useEffect(() => {
		if (!advancedFrom) return
		const moved = headId !== null && headId !== advancedFrom.head
		// The next point changed without a new Dépêche: the gesture went nowhere (dropped).
		if (moved || nextPoiId !== advancedFrom.poiId) settle()
		if (moved) onAdvanced?.()
	}, [advancedFrom, headId, nextPoiId, onAdvanced])
	const advance = async (assetId: string) => {
		if (!outbox || !advanceTo || advancing.current) return // a second tap would skip a POI
		advancing.current = true
		setAdvancedFrom({ head: headId, poiId: advanceTo.poiId })
		const outcome = await outbox.submit({
			kind: 'tour-advance',
			...{ id: generateId(), operationId, assetId, poiId: advanceTo.poiId },
			fromDispatchId: advanceTo.fromDispatchId ?? undefined,
			...{ createdAt: Date.now(), status: 'pending', attempts: 0 },
		})
		if (outcome.kind === 'sent' || (outcome.kind === 'queued' && outcome.accepted)) return
		settle()
		const key = outcome.kind === 'gave-up' ? genericFailureMessageKey(outcome.messageKey) : null
		setFeedbackKey(key ?? FEEDBACK_KEYS.failed)
		onRefused?.(key ?? FEEDBACK_KEYS.failed)
	}
	const addMutation = useMutation(trpc.tour.addStop.mutationOptions({ onSuccess: refreshTour }))
	const removeMutation = useMutation(
		trpc.tour.removeStop.mutationOptions({ onSuccess: refreshTour }),
	)
	const reorderMutation = useMutation(trpc.tour.reorder.mutationOptions({ onSuccess: refreshTour }))
	// The first planned POI then waits as « Suivant » with « Naviguer ».
	const unassignMutation = useMutation(
		trpc.poiAssignment.unassign.mutationOptions({
			onSuccess: async () => {
				await Promise.all([refreshTour(), refreshDispatch()])
			},
		}),
	)
	// A second tap before the first one's render would end the same Dépêche twice.
	const endingHead = useRef<string | null>(null)

	const run = (invoke: (onError: (error: unknown) => void) => void) =>
		runLiaisonGatedAction(
			offline,
			FEEDBACK_KEYS,
			(key) => {
				setFeedbackKey(key)
				if (key) onRefused?.(key)
			},
			invoke,
		)

	return {
		advance: (assetId) => void advance(assetId),
		addStop: (assetId, poiId) =>
			run((onError) => addMutation.mutate({ assetId, poiId }, { onError })),
		removeStop: (id) => run((onError) => removeMutation.mutate({ id }, { onError })),
		removeHead: (id) => {
			if (endingHead.current === id) return
			run((onError) => {
				endingHead.current = id
				unassignMutation.mutate(
					{ id },
					{
						onError,
						onSettled: () => {
							endingHead.current = null
						},
					},
				)
			})
		},
		reorder: (assetId, stopIds) =>
			run((onError) => reorderMutation.mutate({ assetId, stopIds }, { onError })),
		feedbackKey,
		busy:
			advancedFrom !== null ||
			[addMutation, removeMutation, reorderMutation, unassignMutation].some((m) => m.isPending),
	}
}
