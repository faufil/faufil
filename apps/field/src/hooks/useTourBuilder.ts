import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { classifySendFailure } from '../lib/poi-outbox-drain'
import { hasPlannedStops, lastAddedStop, tapOutcome } from '../lib/tour-builder'
import { useTRPC } from '../lib/trpc'
import { resolveMapPermissions } from '../screens/MapScreen.data'
import { useTourRefresh } from './useTourRefresh'

const FEEDBACK = {
	inOther: 'field.tour.inOtherTour',
	offline: 'field.tour.offlineRefused',
	failed: 'field.tour.failed',
}

export interface TourBuilder {
	// « Nouvelle tournée » is open: a POI touched on the map goes last in the Tournée.
	open: boolean
	// Same doors as « Y aller »: a Moyen, not Observateur, `fieldPoiSelfAssignmentEnabled`.
	allowed: boolean
	// « Placer un nouveau point »: the Operation lets this person create POI.
	canCreatePoi: boolean
	// The Moyen already has planned POI: no « Créer » nor « Commencer une tournée ».
	hasTour: boolean
	offline: boolean
	// An i18n key: a refused point, or null.
	feedbackKey: string | null
	canRemoveLast: boolean
	start: (poiId?: string) => void
	tap: (poiId: string) => void
	removeLast: () => void
	close: () => void
	// A POI created with « Placer un nouveau point »: added once the server has it.
	onPoiCreated: (poiId: string) => void
}

interface Props {
	operationId: string
	offline: boolean
}

// The session of « Nouvelle tournée ». Every touched POI is sent with `tour.addStop`
// one after the other, never together, so two quick taps keep the order of the gestures. Like
// every Tournée gesture, nothing is queued without the Liaison: a refused point is said
// and gets no number. The numbers, the trace and the totals are the server's (`tour.list`), so a
// POI added by the PC meanwhile shows at its own place.
export function useTourBuilder({ operationId, offline }: Props): TourBuilder {
	const trpc = useTRPC()
	const { refreshTour } = useTourRefresh(operationId)
	const { data: tours } = useQuery(trpc.tour.list.queryOptions({ operationId }))
	const { data: pois } = useQuery(trpc.poi.list.queryOptions({ operationId }))
	const { data: operation } = useQuery(trpc.operation.get.queryOptions({ id: operationId }))
	const { data: myRole } = useQuery(trpc.operationMember.myRole.queryOptions({ operationId }))
	const assignment = useQuery(trpc.assignment.myCurrent.queryOptions({ operationId })).data
	const assetId = assignment?.assetId ?? null
	const permissions = resolveMapPermissions({
		myRole,
		fieldPoiCreationEnabled: operation?.fieldPoiCreationEnabled,
		fieldPoiSelfAssignmentEnabled: operation?.fieldPoiSelfAssignmentEnabled,
	})
	const allowed = assetId !== null && permissions.canSelfAssignPoi

	const [open, setOpen] = useState(false)
	const [added, setAdded] = useState<string[]>([])
	const [feedbackKey, setFeedbackKey] = useState<string | null>(null)
	const addMutation = useMutation(trpc.tour.addStop.mutationOptions())
	const removeMutation = useMutation(trpc.tour.removeStop.mutationOptions())

	// Read when a queued tap's turn comes, not when it was made.
	const offlineRef = useRef(offline)
	offlineRef.current = offline
	const chain = useRef<Promise<void>>(Promise.resolve())
	const queued = useRef(new Set<string>())
	const awaiting = useRef(new Set<string>())
	const session = useRef(0)

	const mine = tours?.find((tour) => tour.assetId === assetId)
	const plannedStopIds = (mine?.stops ?? []).map((stop) => stop.id)
	const lastAdded = lastAddedStop(added, plannedStopIds)

	const refuse = (error: unknown) => {
		const conflict = (error as { data?: { code?: string } })?.data?.code === 'CONFLICT'
		if (conflict) return setFeedbackKey(FEEDBACK.inOther)
		setFeedbackKey(classifySendFailure(error).kind === 'retry' ? FEEDBACK.offline : FEEDBACK.failed)
	}

	function send(poiId: string) {
		if (!assetId) return
		const mySession = session.current
		queued.current.add(poiId)
		chain.current = chain.current.then(async () => {
			try {
				if (offlineRef.current) return setFeedbackKey(FEEDBACK.offline)
				const stop = await addMutation.mutateAsync({ assetId, poiId })
				if (session.current === mySession) setAdded((ids) => [...ids, stop.id])
				// Until `tour.list` has it, a second tap on the same POI would be sent again.
				await refreshTour()
			} catch (error) {
				if (session.current === mySession) refuse(error)
			} finally {
				queued.current.delete(poiId)
			}
		})
	}

	function tap(poiId: string) {
		setFeedbackKey(null)
		if (!assetId || !allowed) return
		if (offline) return setFeedbackKey(FEEDBACK.offline)
		const outcome = tapOutcome(tours ?? [], assetId, poiId, queued.current)
		if (outcome === 'inOther') return setFeedbackKey(FEEDBACK.inOther)
		if (outcome === 'add') send(poiId)
	}

	// A POI created from the sheet is added once `poi.list` has it: before that, the server
	// would not find it. One left in the outbox (Liaison lost) is never added.
	const knownPoiIds = (pois ?? []).map((poi) => poi.id).join()
	// biome-ignore lint/correctness/useExhaustiveDependencies: `knownPoiIds` is the trigger; `send` reads the current render.
	useEffect(() => {
		const known = new Set(knownPoiIds.split(','))
		for (const id of awaiting.current) {
			if (!known.has(id)) continue
			awaiting.current.delete(id)
			if (open) send(id)
		}
	}, [knownPoiIds])

	const close = () => {
		session.current += 1
		awaiting.current.clear()
		setOpen(false)
		setAdded([])
		setFeedbackKey(null)
	}
	// The Moyen or the right went away with the sheet open.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `allowed` is the trigger.
	useEffect(() => void (!allowed && open && close()), [allowed])

	return {
		open,
		allowed,
		canCreatePoi: permissions.canCreatePoi,
		hasTour: hasPlannedStops(tours ?? [], assetId),
		offline,
		feedbackKey,
		canRemoveLast: lastAdded !== null && !removeMutation.isPending,
		start(poiId) {
			if (!allowed) return
			close()
			setOpen(true)
			if (poiId) tap(poiId)
		},
		tap,
		removeLast() {
			if (!lastAdded) return
			setFeedbackKey(null)
			if (offline) return setFeedbackKey(FEEDBACK.offline)
			removeMutation.mutate(
				{ id: lastAdded },
				{
					onSuccess: () => {
						setAdded((ids) => ids.filter((id) => id !== lastAdded))
						void refreshTour()
					},
					onError: refuse,
				},
			)
		},
		close,
		onPoiCreated(poiId) {
			if (open) awaiting.current.add(poiId)
		},
	}
}
