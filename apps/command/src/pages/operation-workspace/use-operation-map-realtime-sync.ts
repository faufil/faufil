import type { QueryClient } from '@tanstack/react-query'
import { useSubscription } from '@trpc/tanstack-react-query'
import type { Dispatch, SetStateAction } from 'react'

import type { useTRPC } from '@/lib/trpc'

import { livePositionSync } from './apply-position-to-cache'
import type { LivePosition } from './operation-map-types'

type TrpcProxy = ReturnType<typeof useTRPC>

interface UseOperationMapRealtimeSyncParams {
	operationId: string
	trpc: TrpcProxy
	queryClient: QueryClient
	setPositions: Dispatch<SetStateAction<Record<string, LivePosition>>>
	invalidatePois: () => void
	invalidateZones: () => void
	invalidateMessages: () => void
}

// Single generic subscription per client, dispatched here by
// `event.type`, instead of one dedicated subscription per domain. Position was the
// pilot; every later domain reuses this same switch rather than opening a second
// subscription. Pulled out of `OperationMap` so "which live event
// invalidates which query" reads in one ~80-line file instead of buried mid a
// 3000+ line component.
export function useOperationMapRealtimeSync({
	operationId,
	trpc,
	queryClient,
	setPositions,
	invalidatePois,
	invalidateZones,
	invalidateMessages,
}: UseOperationMapRealtimeSyncParams) {
	// Dépêches, POI and Zones change the Tournées' heads and legs too.
	const invalidateTours = () =>
		queryClient.invalidateQueries({ queryKey: trpc.tour.list.queryKey({ operationId }) })

	const invalidatePoiAssignmentQueries = () => {
		invalidateTours()
		queryClient.invalidateQueries({
			queryKey: trpc.poiAssignment.listActive.queryKey({ operationId }),
		})
		queryClient.invalidateQueries({ queryKey: trpc.poiAssignment.listForPoi.queryKey() })
		queryClient.invalidateQueries({
			queryKey: trpc.poiAssignment.listRoutes.queryKey({ operationId }),
		})
	}

	const livePositions = livePositionSync(queryClient, trpc, operationId, setPositions)

	useSubscription(
		trpc.realtime.subscribe.subscriptionOptions(
			{ operationId },
			{
				onStarted: livePositions.catchUp,
				// Deliberately kept running during replay (not gated on
				// `replayActive`): the *displayed* map freezes because it renders the
				// replay state read from `replay.track`, but keeping `positions` current in the
				// background means returning to live shows fresh data immediately rather
				// than the stale frame captured when replay began.
				onData: (event) => {
					switch (event.type) {
						case 'asset.position.updated':
							livePositions.receive(event)
							break
						// A new dispatch (created) or a crew "J'ai vu" (acknowledged)
						// lands live rather than after the local author's own invalidation.
						// Refreshes the same POI Assignment queries this file already reads
						// (listActive drives the `hasActiveAssignment` pin, mirrored in the
						// Équipes panel; listForPoi feeds the assign dialog; listRoutes the
						// map's route lines) — re-fetch on the event, same approach as every
						// other mutation's onSuccess here, no local cache surgery needed.
						case 'poiAssignment.created':
						case 'poiAssignment.acknowledged':
							invalidatePoiAssignmentQueries()
							break
						// `unassigned` (previously emitted no event at all — a
						// pre-existing gap fixed alongside opening the new self-service door).
						// `arrived` joins it: arrival now also ends the dispatch (same
						// `endedAt` effect as `unassigned`), on top of the Asset's own
						// `statusId` change (a separate `asset.updated` event, already handled
						// by the Asset roster invalidation elsewhere).
						// Ending a dispatch is also exactly the trigger for a
						// temporary POI's `poi.list` visibility to flip off (see POI's own doc
						// comment in CONTEXT.md): the `points_of_interest` row itself never
						// changes, so no `poi.updated` event fires for it. Invalidating
						// `poi.list` here too is what makes it disappear live from every
						// *other* watching session's map/panel — the acting session's own
						// mutation call already does this locally.
						case 'poiAssignment.unassigned':
						case 'poiAssignment.arrived':
							invalidatePoiAssignmentQueries()
							invalidatePois()
							break
						// A moving target Asset deviated far enough to trigger a
						// server-side recalculation (`realtime.ts`'s position
						// pipeline) with no local mutation/`onSuccess` of its own to
						// invalidate off of — only `listRoutes` changed, `listActive`'s row
						// (poiName/targetAssetName/timestamps) didn't.
						case 'poiAssignment.routeUpdated':
							queryClient.invalidateQueries({
								queryKey: trpc.poiAssignment.listRoutes.queryKey({ operationId }),
							})
							break
						// POI/Zone — invalidate the shared `poi.list`/`zone.list` query
						// (same key `poi-panel.tsx` reads, one React Query cache), so the acting
						// session's own local `onSuccess` invalidation and every *other*
						// session's live event converge on one refetch path. A `zone.updated`
						// carrying `status: 'levé'` is what makes a raised Zone vanish from
						// `buildActiveZonesGeoJSON`'s result on the watching session.
						case 'poi.created':
						case 'poi.updated':
						case 'poi.deleted':
							invalidatePois()
							invalidateTours()
							break
						case 'zone.created':
						case 'zone.updated':
						case 'zone.deleted':
							invalidateZones()
							invalidateTours()
							break
						case 'tour.changed':
							invalidateTours()
							break
						// A bulk import/lot deletion touching many rows at
						// once; same invalidation as a single create/update/delete, no
						// per-row payload to react to (see emitPoiBatchChanged's comment).
						case 'poi.batchChanged':
							invalidatePois()
							invalidateTours()
							break
						case 'zone.batchChanged':
							invalidateZones()
							invalidateTours()
							break
						// No payload on a layer change: refetch the whole tree, and
						// the Calques liés, whose conversion state it also signals.
						case 'layer.changed':
							queryClient.invalidateQueries({ queryKey: trpc.layer.tree.queryKey({ operationId }) })
							queryClient.invalidateQueries({
								queryKey: trpc.layerLink.list.queryKey({ operationId }),
							})
							break
						// The bubble a field message opens, and a
						// removed photo. The bubble-open decision (reduceBubbleQueue) reacts to the
						// refetched list, not to the event, so every session watching the map (the
						// sender's own included) agrees on which bubble is open.
						case 'message.created':
						case 'message.attachmentRemoved':
							invalidateMessages()
							break
					}
				},
			},
		),
	)
}
