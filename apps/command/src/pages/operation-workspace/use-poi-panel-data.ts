import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'

import { DEFAULT_MAP_CENTER } from './default-map-center'
import type { PoiRow } from './dialogs'
import {
	EMPTY_POI_PANEL_FILTER,
	type GeoPoint,
	type MapBounds,
	type PoiPanelFilterState,
	filterPoiPanel,
	isPoiPanelFilterActive,
} from './poi-panel-filter'
import type { ZoneRow } from './zone-dialogs'

// What the POI tab reads and writes, in both layouts: the lists, the filter, and the
// row gestures. The desktop panel and the phone one only differ in how they show it.
export function usePoiPanelData({
	operationId,
	viewportCenter,
	mapBounds,
	onEditPoi,
}: {
	operationId: string
	viewportCenter: GeoPoint | undefined
	mapBounds: MapBounds | null
	onEditPoi: (poi: PoiRow) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [filter, setFilter] = useState<PoiPanelFilterState>(EMPTY_POI_PANEL_FILTER)

	const pois = useQuery(trpc.poi.list.queryOptions({ operationId }))
	// All zones, including levée ones — the map itself hides those entirely,
	// so this list is the only place a levée Zone stays reachable
	// to reactivate it.
	const zones = useQuery(trpc.zone.list.queryOptions({ operationId }))
	// A failed `poi.list`/`zone.list` used to render as "Aucun point ni
	// zone posé" — identical to a genuinely empty Operation.
	const isError = pois.isError || zones.isError
	function retry() {
		if (pois.isError) void pois.refetch()
		if (zones.isError) void zones.refetch()
	}

	const invalidate = () =>
		queryClient.invalidateQueries({ queryKey: trpc.poi.list.queryKey({ operationId }) })
	const createPoi = useMutation(trpc.poi.create.mutationOptions({ onSuccess: invalidate }))
	const updatePoi = useMutation(trpc.poi.update.mutationOptions({ onSuccess: invalidate }))
	const setZoneStatus = useMutation(
		trpc.zone.setStatus.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({ queryKey: trpc.zone.list.queryKey({ operationId }) }),
		}),
	)

	/** At the view's center. The desktop names it in the edit dialog, the phone before. */
	function placePoint(poiTypeId: string, name?: string, onPlaced?: () => void) {
		createPoi.mutate(
			{
				operationId,
				name: name?.trim() || t('workspace.poi.newPointName'),
				poiTypeId,
				...(viewportCenter ?? DEFAULT_MAP_CENTER),
			},
			{ onSuccess: (created) => (onPlaced ? onPlaced() : onEditPoi(created)) },
		)
	}

	const result = filterPoiPanel({
		pois: pois.data ?? [],
		zones: zones.data ?? [],
		filter,
		mapBounds,
		viewCenter: viewportCenter ?? null,
	})

	return {
		filter,
		setFilter,
		filterActive: isPoiPanelFilterActive(filter),
		resetFilter: () => setFilter(EMPTY_POI_PANEL_FILTER),
		result,
		isError,
		retry,
		placePoint,
		placing: createPoi.isPending,
		toggleDangerous: (poi: PoiRow) => updatePoi.mutate({ id: poi.id, dangerous: !poi.dangerous }),
		toggleRaised: (zone: ZoneRow) =>
			setZoneStatus.mutate({ id: zone.id, status: zone.status === 'levé' ? 'actif' : 'levé' }),
	}
}

export type PoiPanelData = ReturnType<typeof usePoiPanelData>
