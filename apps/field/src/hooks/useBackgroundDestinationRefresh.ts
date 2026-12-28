import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import type { LocationReading } from '../lib/location/types'
import { type RequestPacer, createRequestPacer } from '../lib/request-pacer'
import { useTRPC } from '../lib/trpc'
import { useAppStateActive } from './useAppStateActive'

// At most one refresh every 30 s, whatever the GPS rate.
export const BACKGROUND_REFRESH_INTERVAL_MS = 30_000

// The destination and the mission context, kept current while the app lives in the
// background. There the realtime stream is closed (`useFieldRealtimeEvent`) and the 15 s polls
// are suspended (`focus-manager.ts`), so the dispatch the server creates on leaving a Tour point
// never reached the app: arrival detection kept watching the old point, and the persistent
// notification kept its name. `headless-task.ts` only covers an app that was stopped.
//
// A GPS fix is the only trigger, never a timer, and it refetches only these two queries: the
// other polls stay suspended, they are what ran the app out of memory (FIELD-2).
//
// `operationId` is the tracking gate (`usePositionTracking`'s own): `null` when tracking is off.
// `paused`, a Pause: the position stays on the phone, so nothing needs refreshing.
export function useBackgroundDestinationRefresh(
	operationId: string | null,
	paused: boolean,
	lastReading: LocationReading | null,
) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const appActive = useAppStateActive()
	const pacerRef = useRef<RequestPacer | null>(null)
	pacerRef.current ??= createRequestPacer(BACKGROUND_REFRESH_INTERVAL_MS)
	const pacer = pacerRef.current

	useEffect(() => {
		if (operationId === null || paused || appActive || lastReading === null) return
		const queryKeys = [
			trpc.poiAssignment.myCurrent.queryKey({ operationId }),
			trpc.field.missionContext.queryKey({ operationId }),
		]
		// Offline, react-query holds the fetch until the network is back: it stays the one
		// request in flight, and the fixes in between are dropped.
		void pacer
			.run(() =>
				Promise.all(
					queryKeys.map((queryKey) => queryClient.refetchQueries({ queryKey, exact: true })),
				),
			)
			.catch(() => {})
	}, [operationId, paused, appActive, lastReading, pacer, queryClient, trpc])
}
