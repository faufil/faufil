import { generateId } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { ARRIVAL_PROXIMITY_METERS, haversineDistanceMeters } from '../lib/geo'
import type { LocationReading } from '../lib/location/types'
import { useTRPC } from '../lib/trpc'
import type { FieldOutboxApi } from './useFieldOutbox'
import type { PoiArrival } from './usePoiArrivalNotification'

interface Props {
	operationId: string
	lastReading: LocationReading | null
	// The shared field outbox (owned by MainTabs): an automatic
	// arrival signalled in a dead zone must not be lost.
	outbox: FieldOutboxApi
	// Told at once, network or not, so the notification doesn't wait on the
	// server (`usePoiArrivalNotification`'s `notify`).
	onDetected: (arrival: PoiArrival) => void
}

// Lifted from AssetScreen's own effect, which only ran
// while the "Moi" tab happened to be mounted: React Navigation's bottom tabs mount
// lazily, so a crew member who stayed on the Map tab — the nominal case while moving
// — never executed it at all. Lives in MainTabs now, same precedent as
// usePoiArrivalNotification/usePoiAcknowledgeOnView: "must run regardless of which
// tab is active". Polls the exact same `poiAssignment.myCurrent` query those
// screens/hooks already poll every 15s (identical queryKey/args) — a cache hit while
// any of them is also mounted, and what keeps the query alive when none of them is.
export function usePoiArrivalDetection({ operationId, lastReading, outbox, onDetected }: Props) {
	const trpc = useTRPC()
	const { data: destination } = useQuery(
		trpc.poiAssignment.myCurrent.queryOptions({ operationId }, { refetchInterval: 15_000 }),
	)
	const onDetectedRef = useRef(onDetected)
	onDetectedRef.current = onDetected

	// Automatic arrival signal, unchanged from AssetScreen's own version:
	// fires once a position update lands within ARRIVAL_PROXIMITY_METERS of the
	// current destination, independent of (and racing) the manual "Je suis arrivé"
	// button in PoiDestinationSheet — whichever fires first wins, neither blocks the
	// other. The ref (keyed on the assignment id, not a plain boolean) guards
	// against re-firing on every subsequent position update within radius, and
	// naturally resets once `destination` becomes a *different* assignment
	// (reassignment before arrival, user story 8) since the new id won't match.
	// Through the shared outbox: an automatic arrival signalled
	// in a dead zone must not be lost, same as the manual button.
	const autoArrivedForIdRef = useRef<string | null>(null)
	useEffect(() => {
		if (!destination || !lastReading || destination.arrivedAt) return
		if (autoArrivedForIdRef.current === destination.id) return
		const distance = haversineDistanceMeters(lastReading, destination)
		if (distance > ARRIVAL_PROXIMITY_METERS) return
		autoArrivedForIdRef.current = destination.id
		void outbox.submit({
			id: generateId(),
			kind: 'poi-mark-arrived',
			operationId,
			poiAssignmentId: destination.id,
			detected: true,
			createdAt: Date.now(),
			status: 'pending',
			attempts: 0,
		})
		onDetectedRef.current({ poiAssignmentId: destination.id, poiName: destination.poiName })
	}, [lastReading, destination, operationId, outbox])
}
