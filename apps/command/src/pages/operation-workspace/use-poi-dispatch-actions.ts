import type { QueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import type { PoiTypeRow } from '@/components/type-dialogs'
import type { useTRPC } from '@/lib/trpc'

type TrpcProxy = ReturnType<typeof useTRPC>

interface UsePoiDispatchActionsParams {
	operationId: string
	poiTypes: PoiTypeRow[]
	trpc: TrpcProxy
	queryClient: QueryClient
	assignPoiMutateAsync: (input: { poiId: string; assetId: string }) => Promise<unknown>
	placeAndDispatchMutateAsync: (input: {
		operationId: string
		lat: number
		lon: number
		name: string
		poiTypeId: string
		assetIds: string[]
	}) => Promise<unknown>
	onClearSelection: () => void
}

// The map's two "dispatch a selection of Moyens" flows, pulled out of
// `OperationMap` alongside its other action hooks (useMapQuickCreate, useZoneDrawing):
// assignSelectionToPoi dispatches to a POI already known (right-clicked on the POI
// itself, or picked from the group menu's dialog); placeAndDispatchAt is
// the blank-map "Aller ici" — no POI exists yet, so it poses a temporary one first.
// The mutations themselves stay defined in operation-map.tsx (same convention as
// useMapQuickCreate's createAsset/createPoi) — only the callbacks that drive them
// live here.
export function usePoiDispatchActions({
	operationId,
	poiTypes,
	trpc,
	queryClient,
	assignPoiMutateAsync,
	placeAndDispatchMutateAsync,
	onClearSelection,
}: UsePoiDispatchActionsParams) {
	const { t } = useTranslation()

	// The POI menu's "Aller ici": the POI is already known (right-clicked), so this
	// dispatches immediately — no intermediate picker dialog, unlike onAssignPoiToSelection
	// (grouped-menu "Envoyer vers un POI", which still needs the user to pick a POI).
	const assignSelectionToPoi = useCallback(
		async (poiId: string, assetIds: string[]) => {
			await Promise.all(assetIds.map((assetId) => assignPoiMutateAsync({ poiId, assetId })))
			queryClient.invalidateQueries({ queryKey: trpc.poiAssignment.listForPoi.queryKey() })
			queryClient.invalidateQueries({ queryKey: trpc.poiAssignment.listActive.queryKey() })
			// Deselect the Moyen(s) once dispatched — the assignment is done, the marker
			// no longer needs to stay selected. Safe now that the trail follows the
			// active dispatch (activeTrailAssetIds above), not the selection: the
			// dispatched Moyen keeps its trail and focused route despite the deselect.
			onClearSelection()
		},
		[assignPoiMutateAsync, queryClient, trpc, onClearSelection],
	)

	// The blank-map "Aller ici" (menu item or Alt+right-click): no POI is
	// known yet, so this poses one — named "Destination", the Operation's default POI Type,
	// same defaulting as createPoiAt — then dispatches every selected Moyen to it, and
	// invalidates poi.list too since a POI was actually created (assignSelectionToPoi above
	// never needs to, its POI already existed).
	const placeAndDispatchAt = useCallback(
		async (lat: number, lon: number, assetIds: string[]) => {
			const poiTypeId = poiTypes[0]?.id
			if (!poiTypeId) return
			await placeAndDispatchMutateAsync({
				operationId,
				lat,
				lon,
				name: t('workspace.poi.destinationName'),
				poiTypeId,
				assetIds,
			})
			queryClient.invalidateQueries({ queryKey: trpc.poi.list.queryKey({ operationId }) })
			queryClient.invalidateQueries({ queryKey: trpc.poiAssignment.listForPoi.queryKey() })
			queryClient.invalidateQueries({ queryKey: trpc.poiAssignment.listActive.queryKey() })
			onClearSelection()
		},
		[placeAndDispatchMutateAsync, poiTypes, operationId, t, queryClient, trpc, onClearSelection],
	)

	return { assignSelectionToPoi, placeAndDispatchAt }
}
