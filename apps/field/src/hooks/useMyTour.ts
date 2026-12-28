import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { LocationReading } from '../lib/location/types'
import { onTourGestureAbandoned } from '../lib/tour-advance-outbox'
import { isOwnTourGestureEcho, markOwnTourGesture } from '../lib/tour-own-gesture'
import {
	EMPTY_TOUR_MEMORY,
	type TourChange,
	type TourMemory,
	type TourPoint,
	type TourView,
	buildTourView,
	describeTourChange,
	nextTourMemory,
} from '../lib/tour-view'
import { useTRPC } from '../lib/trpc'
import { useFieldRealtimeEvent } from './useFieldRealtimeEvent'
import { useFieldSession } from './useFieldSession'
import { useTourHead } from './useTourHead'

interface Props {
	operationId: string
	lastReading: LocationReading | null
}

export interface MyTour {
	assetId: string | null
	view: TourView
	// Ids of the planned stops, in order (reordering sends the whole new order).
	stopIds: string[]
	// « 3 points ajoutés après celui-ci » — what the last update from someone else changed.
	change: TourChange | null
	dismissChange: () => void
	// « Naviguer »: where to, from which Dépêche, and the Dépêche in progress.
	advance?: {
		advanceTo: { poiId: string; fromDispatchId: string | null } | null
		headId: string | null
	}
}

// The crew's own Tournée: `tour.list` filtered to its Moyen, kept
// live by `tour.changed` (and by dispatch events, since the head is the active Dépêche).
export function useMyTour({ operationId, lastReading }: Props): MyTour {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { session } = useFieldSession()
	const myUserId = session?.user.id ?? null

	const { data: assignment } = useQuery(trpc.assignment.myCurrent.queryOptions({ operationId }))
	const assetId = assignment?.assetId ?? null

	const tourQuery = trpc.tour.list.queryOptions({ operationId }, { refetchInterval: 15_000 })
	const { data: tours, isSuccess } = useQuery(tourQuery)
	const { data: pois } = useQuery(trpc.poi.list.queryOptions({ operationId }))

	useFieldRealtimeEvent((event) => {
		if (
			event.type === 'tour.changed' ||
			event.type === 'poiAssignment.created' ||
			event.type === 'poiAssignment.unassigned' ||
			event.type === 'poiAssignment.arrived'
		) {
			queryClient.invalidateQueries({ queryKey: tourQuery.queryKey })
		}
	})

	const mine = useMemo(
		() => tours?.find((tour) => tour.assetId === assetId) ?? null,
		[tours, assetId],
	)
	const stops = useMemo(() => mine?.stops ?? [], [mine])
	const { head, left: leftDispatchId } = useTourHead(mine?.head ?? null, stops.length)

	const poiById = useMemo(() => {
		const map = new Map<string, TourPoint>()
		for (const poi of pois ?? []) {
			map.set(poi.id, { id: poi.id, name: poi.name, lat: poi.lat, lon: poi.lon })
		}
		return map
	}, [pois])

	// « Tournée terminée » only follows a Tournée that had planned POI: a lone Dépêche that
	// arrived is an ordinary arrival, not the end of anything, even after an
	// earlier Tournée ended. Idempotent write during render (equal inputs give equal memory).
	const memory = useRef<TourMemory>(EMPTY_TOUR_MEMORY)
	memory.current = nextTourMemory(memory.current, assetId, head, stops.length)
	const wasTour = memory.current.wasTour

	const view = useMemo(
		() =>
			buildTourView({
				head,
				stops,
				pois: poiById,
				myUserId,
				from: lastReading,
				wasTour,
			}),
		[head, stops, poiById, myUserId, lastReading, wasTour],
	)

	const [change, setChange] = useState<TourChange | null>(null)
	const previous = useRef<{ head: typeof head; stops: typeof stops } | null>(null)
	const dismissChange = useCallback(() => setChange(null), [])
	// A gesture made without network that the server set aside: said once, and the
	// Tournée that follows from the server isn't news on top of it.
	useEffect(
		() =>
			onTourGestureAbandoned(() => {
				markOwnTourGesture()
				setChange({ added: 0, removed: 0, reordered: false })
			}),
		[],
	)

	// The first snapshot is a baseline, never a change.
	useEffect(() => {
		if (!isSuccess) return
		const snapshot = { head, stops }
		const before = previous.current
		previous.current = snapshot
		if (!before) return
		// The echo of the crew's own gesture isn't news (the server doesn't push it to the
		// author either).
		if (isOwnTourGestureEcho()) return
		const diff = describeTourChange(before, snapshot)
		if (diff) setChange(diff)
	}, [isSuccess, head, stops])

	const stopIds = useMemo(
		() => [...stops].sort((a, b) => a.rank - b.rank).map((stop) => stop.id),
		[stops],
	)

	return {
		assetId,
		view,
		stopIds,
		change,
		dismissChange,
		advance: {
			advanceTo: view.next?.poiId
				? { poiId: view.next.poiId, fromDispatchId: leftDispatchId }
				: null,
			headId: view.items.find((item) => item.dispatchId)?.dispatchId ?? null,
		},
	}
}
