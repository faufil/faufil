import { useQueryClient } from '@tanstack/react-query'

import { useTRPC } from '../lib/trpc'
import { useFieldRealtimeEvent } from './useFieldRealtimeEvent'

interface Props {
	operationId: string
}

// MapScreen's four subscriptions against the single merged field channel
// (useFieldRealtimeEvent's own comment) used to be four separate
// `useFieldRealtimeEvent` registrations scattered through the component body.
// Consolidated here so "which event refreshes what" reads as one block. Each
// query invalidated below keeps its own 15s poll as a fallback (a missed/dropped
// live event, or the AppState-driven reconnection gap while backgrounded) —
// same "live push + polling fallback" convention MapScreen already applies
// everywhere else; this hook only owns the live-push half.
export function useMapScreenRealtime({ operationId }: Props): void {
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	useFieldRealtimeEvent((event) => {
		switch (event.type) {
			// A teammate's Moyen position moved.
			case 'asset.position.updated':
				queryClient.invalidateQueries({
					queryKey: trpc.position.listMyOrganizationCurrentAssets.queryKey({ operationId }),
				})
				break
			// Zone create/update/delete isn't part of `subscribeField`'s
			// realtime union (checked against routers/realtime.ts), so `zone.list`
			// relies solely on its own 15s poll — not handled here.
			case 'poi.created':
			case 'poi.updated':
			case 'poi.deleted':
			// A bulk import touching many POI rows at once; same
			// invalidation, no per-row payload (see emitPoiBatchChanged's comment).
			case 'poi.batchChanged':
				queryClient.invalidateQueries({ queryKey: trpc.poi.list.queryKey({ operationId }) })
				break
			// A dispatch made/acknowledged/ended from another device
			// (PC "J'ai vu", a self-assign elsewhere, a recall, or an arrival — which
			// also ends the dispatch, same effect as `.unassigned`) refreshes both this
			// screen's own destination and the active-dispatch set.
			case 'poiAssignment.created':
			case 'poiAssignment.acknowledged':
			case 'poiAssignment.unassigned':
			case 'poiAssignment.arrived':
				queryClient.invalidateQueries({
					queryKey: trpc.poiAssignment.myCurrent.queryKey({ operationId }),
				})
				queryClient.invalidateQueries({
					queryKey: trpc.poiAssignment.listActive.queryKey({ operationId }),
				})
				break
			// A route's `computing`/final status.
			case 'poiAssignment.routeUpdated':
				queryClient.invalidateQueries({
					queryKey: trpc.poiAssignment.listRoutes.queryKey({ operationId }),
				})
				break
		}
	})
}
