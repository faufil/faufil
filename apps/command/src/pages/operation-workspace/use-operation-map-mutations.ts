import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type RefObject, useCallback } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import { useTRPC } from '@/lib/trpc'

import type { PoiRow } from './dialogs'
import { usePendingDrag } from './use-pending-drag'

// The writes the map makes itself, the invalidations the realtime events reuse, and
// the two marker drags that end in one of those writes.
export function useOperationMapMutations({
	operationId,
	mapRef,
	onEditPoi,
}: {
	operationId: string
	mapRef: RefObject<MapRef | null>
	onEditPoi: (poi: PoiRow) => void
}) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	// Also invalidates `importBatch.list`, kept in sync with poi.list.
	const invalidatePois = () => {
		queryClient.invalidateQueries({ queryKey: trpc.poi.list.queryKey({ operationId }) })
		queryClient.invalidateQueries({ queryKey: trpc.importBatch.list.queryKey({ operationId }) })
	}
	const setManualPosition = useMutation(trpc.position.setManualPosition.mutationOptions())
	const updatePoi = useMutation(trpc.poi.update.mutationOptions({ onSuccess: invalidatePois }))
	// Blank-map context menu's "Créer un POI ici" — same create-then-edit flow as the
	// POI panel's own "Point" tool (handlePlacePoint), just dropped at the right-clicked
	// spot instead of DEFAULT_MAP_CENTER.
	const createPoi = useMutation(
		trpc.poi.create.mutationOptions({
			onSuccess: (created) => {
				invalidatePois()
				onEditPoi(created)
			},
		}),
	)
	// Blank-map context menu's "Créer un moyen ici" — asset.create has no lat/lon of its
	// own (see setManualPosition above), so the drop point (closed over at the call site,
	// from mapMenu) is applied as a second mutation once the Asset exists, then the edit
	// dialog opens for name/type/team.
	const createAsset = useMutation(
		trpc.asset.create.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({ queryKey: trpc.asset.list.queryKey({ operationId }) }),
		}),
	)
	const invalidateZones = () => {
		queryClient.invalidateQueries({ queryKey: trpc.zone.list.queryKey({ operationId }) })
		queryClient.invalidateQueries({ queryKey: trpc.importBatch.list.queryKey({ operationId }) })
	}
	const invalidateMessages = () =>
		queryClient.invalidateQueries({
			queryKey: trpc.message.list.queryKey({ operationId, kind: 'mine' }),
		})
	const setZoneStatus = useMutation(
		trpc.zone.setStatus.mutationOptions({ onSuccess: invalidateZones }),
	)
	const updateZoneGeometry = useMutation(
		trpc.zone.update.mutationOptions({ onSuccess: invalidateZones }),
	)
	// No onSuccess here — invalidation happens once in usePoiDispatchActions, after every
	// mutation it fires has settled (see that hook for both mutations' rationale).
	const assignPoi = useMutation(trpc.poiAssignment.assign.mutationOptions())
	const placeAndDispatch = useMutation(trpc.poiAssignment.placeAndDispatch.mutationOptions())

	// Shared, stable callbacks handed to every marker — see AssetMarkerView's comment for
	// why identity stability here is what actually lets React.memo skip unrelated markers.
	const confirmAssetDrag = useCallback(
		(assetId: string, lat: number, lon: number) => {
			setManualPosition.mutate({ operationId, assetId, lat, lon })
		},
		[operationId, setManualPosition.mutate],
	)
	const assetDrag = usePendingDrag(mapRef, confirmAssetDrag)

	const confirmPoiDrag = useCallback(
		(poiId: string, lat: number, lon: number) => {
			updatePoi.mutate({ id: poiId, lat, lon })
		},
		[updatePoi.mutate],
	)
	const poiDrag = usePendingDrag(mapRef, confirmPoiDrag)

	return {
		invalidatePois,
		invalidateZones,
		invalidateMessages,
		setManualPosition,
		updatePoi,
		createPoi,
		createAsset,
		setZoneStatus,
		updateZoneGeometry,
		assignPoi,
		placeAndDispatch,
		assetDrag,
		poiDrag,
	}
}
