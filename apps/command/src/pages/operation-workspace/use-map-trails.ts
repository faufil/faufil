import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'

import { buildDebugPositionsGeoJSON } from '@/lib/debug-positions-geojson'
import type { TrailSmoothingStepMinutes, TrailWindowMinutes } from '@/lib/map-preferences'
import type { ReplayMapState } from '@/lib/replay-track'
import { buildReplayTrailGeoJSON } from '@/lib/replay-trail-geojson'
import { buildMultiAssetTrailBreadcrumbs } from '@/lib/trail-breadcrumbs'
import { useTRPC } from '@/lib/trpc'

import { useAssetTripDrawnAssetId } from './asset-trip-drawing'

// The lines drawn behind the Moyens: their trail (live or replayed), and the raw
// per-user positions of the debug view.
export function useMapTrails({
	operationId,
	selectedAssetIds,
	hoveredAssetId,
	activePoiAssignments,
	replay,
	trailWindowMinutes,
	trailSmoothingStepMinutes,
	assetColorsMap,
	debugPositionsAssetId,
}: {
	operationId: string
	selectedAssetIds: ReadonlySet<string>
	hoveredAssetId: string | null | undefined
	activePoiAssignments: readonly { assetId: string }[] | undefined
	replay: ReplayMapState | null | undefined
	trailWindowMinutes: TrailWindowMinutes
	trailSmoothingStepMinutes: TrailSmoothingStepMinutes
	assetColorsMap: ReadonlyMap<string, string>
	debugPositionsAssetId: string | null
}) {
	const trpc = useTRPC()
	// The map trail, toggled from the single-Moyen context menu: the marker's click is
	// already the multi-select toggle, a trail there would open as a side effect of it.
	const [trailAssetId, setTrailAssetId] = useState<string | null>(null)

	const trailSince = useMemo(
		() => new Date(Date.now() - trailWindowMinutes * 60 * 1000),
		[trailWindowMinutes],
	)

	const activeTrailAssetIds = useMemo(() => {
		const set = new Set<string>(selectedAssetIds)
		if (trailAssetId) set.add(trailAssetId)
		if (hoveredAssetId) set.add(hoveredAssetId)
		// A dispatched Moyen keeps its trail while it has an active POI route,
		// independent of selection. This decouples the trail from `selectedAssetIds`
		// so assigning a destination (and deselecting the marker right after, below)
		// no longer makes the just-dispatched Moyen's trail vanish the instant its
		// route appears — the route and the path that led to it stay shown together.
		for (const assignment of activePoiAssignments ?? []) set.add(assignment.assetId)
		return set
	}, [selectedAssetIds, trailAssetId, hoveredAssetId, activePoiAssignments])
	// Anchored on `now`: none while replaying. Nor for a drawn Trajet's Moyen.
	const tripAssetId = useAssetTripDrawnAssetId()
	const trailAssetIdsArray = useMemo(
		() => (replay ? [] : Array.from(activeTrailAssetIds).filter((id) => id !== tripAssetId)),
		[replay, activeTrailAssetIds, tripAssetId],
	)

	const { data: trailHistory } = useQuery(
		trpc.position.listHistory.queryOptions(
			{
				operationId,
				assetIds: trailAssetIdsArray,
				since: trailSince,
				stepMinutes: trailSmoothingStepMinutes,
			},
			{ enabled: trailAssetIdsArray.length > 0 },
		),
	)
	const trailHistoryPoints = trailHistory?.points ?? []

	// The replay trail is the same unsampled history as the markers, cut at T.
	const trailLineGeoJSON = useMemo(
		() =>
			replay
				? buildReplayTrailGeoJSON(replay, assetColorsMap)
				: buildMultiAssetTrailBreadcrumbs(trailHistoryPoints, assetColorsMap).lineGeoJSON,
		[replay, trailHistoryPoints, assetColorsMap],
	)

	// The debug view's raw per-user position lines, distinct from the
	// computed-position trail above. Same procedure and same `limit: 50` as
	// the Équipes panel's debug dialog list, so both share one React Query
	// cache entry (identical queryKey+args) instead of double-fetching the
	// first page; unlike the dialog's own "Load more" button, this side
	// auto-drains every page so the line covers the Asset's full available
	// history rather than stopping at one page like the list view does.
	const debugPositionsQuery = useInfiniteQuery(
		trpc.position.listRaw.infiniteQueryOptions(
			{ operationId, assetId: debugPositionsAssetId ?? '', limit: 50 },
			{
				getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
				enabled: debugPositionsAssetId !== null,
			},
		),
	)
	useEffect(() => {
		if (debugPositionsQuery.hasNextPage && !debugPositionsQuery.isFetchingNextPage) {
			debugPositionsQuery.fetchNextPage()
		}
	}, [debugPositionsQuery.hasNextPage, debugPositionsQuery.isFetchingNextPage, debugPositionsQuery])
	const { geoJSON: debugPositionsGeoJSON, lines: debugPositionsLines } = useMemo(
		() =>
			buildDebugPositionsGeoJSON(
				debugPositionsQuery.data?.pages.flatMap((page) => page.rows) ?? [],
			),
		[debugPositionsQuery.data],
	)

	return {
		trailAssetId,
		setTrailAssetId,
		trailLineGeoJSON,
		debugPositionsGeoJSON,
		debugPositionsLines,
	}
}
