import { useEffect, useMemo, useRef, useState } from 'react'

import { useArrivalSignal } from './useArrivalSignal'

interface LiveHead {
	id: string
	poiId: string | null
	arrivedAt?: string | null
}

interface Reached {
	dispatchId: string
	poiId: string | null
	at: string
}

// The head of the crew's Tournée, as `buildTourView` reads it. The server ends a
// Dépêche as it records the arrival, so `tour.list` drops the head at once. The head just
// reached stays on screen as « Atteint » (« 1 sur 4 »), from the arrival signal (any of
// the arrival doors), until another head comes or the Tournée empties. Only once the server has
// the arrival: before that, `tour.advance` refuses, and a queued arrival keeps its « Arrivée en
// attente d'envoi » card (planche 15).
export function useTourHead(live: LiveHead | null, stopCount: number) {
	const [reached, setReached] = useState<Reached | null>(null)
	const lastHead = useRef<{ id: string; poiId: string | null } | null>(null)
	if (live) lastHead.current = { id: live.id, poiId: live.poiId }
	useArrivalSignal(({ poiAssignmentId }) => {
		const known = lastHead.current
		if (known?.id !== poiAssignmentId) return
		setReached({ dispatchId: known.id, poiId: known.poiId, at: new Date().toISOString() })
	})
	const liveId = live?.id ?? null
	const stale =
		reached !== null && ((liveId ?? reached.dispatchId) !== reached.dispatchId || stopCount === 0)
	useEffect(() => {
		if (stale) setReached(null)
	}, [stale])

	const hasLive = live !== null
	const livePoiId = live?.poiId ?? null
	const liveArrivedAt = live?.arrivedAt ?? null
	// The Dépêche « Naviguer » leaves, reached or not (`fromDispatchId`).
	const left = lastHead.current?.id ?? null
	const head = useMemo(() => {
		if (hasLive) return { poiId: livePoiId, arrivedAt: liveArrivedAt, dispatchId: liveId }
		return reached && !stale
			? { poiId: reached.poiId, arrivedAt: reached.at, dispatchId: null }
			: null
	}, [hasLive, livePoiId, liveArrivedAt, liveId, reached, stale])
	return { head, left }
}
