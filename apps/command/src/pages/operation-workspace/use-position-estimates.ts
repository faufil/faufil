import { type ReachableAreaResult, positionEstimateMinutesByProfile } from '@faufil/domain'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'

import type { AssetTypeRow } from '@/components/type-dialogs'
import type {
	ActivePoiAssignmentInput,
	PoiAssignmentRouteInput,
} from '@/lib/operation-map-geometry'
import {
	type EstimateCandidate,
	type PositionEstimateDrawing,
	buildPositionEstimateDrawing,
	isZoneShown,
	needsReachableArea,
	selectEstimateCandidates,
} from '@/lib/position-estimates'
import { useTRPC } from '@/lib/trpc'

import type { AssetRow, AssetStatusRow, LivePosition } from './operation-map-types'

// The point fantôme moves every 5 seconds or so, computed here, without a
// request at each step. The average speeds and the zones are refreshed every minute: the
// server rounds the isochrone to 5-minute steps anyway.
const GHOST_TICK_MS = 5_000
const ESTIMATE_REFRESH_MS = 60_000

const EMPTY_DRAWING: PositionEstimateDrawing = {
	ghosts: [],
	zones: { type: 'FeatureCollection', features: [] },
	lines: { type: 'FeatureCollection', features: [] },
}

export interface PositionEstimatesParams {
	operationId: string
	// The box is checked and the map is live (never in the Rejeu).
	enabled: boolean
	assets: readonly AssetRow[]
	assetTypeById: ReadonlyMap<string, AssetTypeRow>
	statusById: ReadonlyMap<string, AssetStatusRow>
	positions: Readonly<Record<string, LivePosition | undefined>>
	assignments: readonly ActivePoiAssignmentInput[]
	routes: readonly PoiAssignmentRouteInput[]
	// The status color of each Moyen, as on its marker.
	assetColors: ReadonlyMap<string, string>
	selectedAssetIds: ReadonlySet<string>
	hoveredAssetId: string | null | undefined
	alarmedAssetIds: ReadonlySet<string>
	filteredOutAssetIds: ReadonlySet<string>
	// A Calque is being edited: everything but the Moyens in Alerte fades.
	dimmed: boolean
}

function useTick(enabled: boolean): Date {
	const [now, setNow] = useState(() => new Date())
	useEffect(() => {
		if (!enabled) return
		setNow(new Date())
		const timer = setInterval(() => setNow(new Date()), GHOST_TICK_MS)
		return () => clearInterval(timer)
	}, [enabled])
	return now
}

export function usePositionEstimates(params: PositionEstimatesParams): PositionEstimateDrawing {
	const { operationId, enabled, assets, statusById, positions, alarmedAssetIds } = params
	const trpc = useTRPC()
	const now = useTick(enabled)
	const { data: estimateMinutes } = useQuery({
		...trpc.position.estimateMinutes.queryOptions({ operationId }),
		enabled,
		refetchInterval: ESTIMATE_REFRESH_MS,
	})

	const candidates = useMemo(() => {
		// Nothing before the durations are known: the defaults could outlive the server's.
		if (!enabled || !estimateMinutes) return []
		const inputs = assets.map((asset) => ({
			assetId: asset.id,
			profile: params.assetTypeById.get(asset.assetTypeId)?.profile,
			statusCode: statusById.get(asset.statusId)?.code,
			// No estimate for a dispersed crew, whose centre is where nobody is.
			position: positions[asset.id]?.places.length ? undefined : positions[asset.id],
		}))
		const maxMinutes = positionEstimateMinutesByProfile(estimateMinutes)
		return selectEstimateCandidates(inputs, params.assignments, params.routes, now, maxMinutes)
	}, [
		enabled,
		assets,
		params.assetTypeById,
		statusById,
		positions,
		params.assignments,
		params.routes,
		now,
		estimateMinutes,
	])

	const { data: averageSpeeds } = useQuery({
		...trpc.position.listAverageSpeeds.queryOptions({ operationId }),
		enabled: candidates.some((candidate) => candidate.route !== null),
		refetchInterval: ESTIMATE_REFRESH_MS,
	})

	const areaAssetIds = candidates
		.filter((candidate) => needsReachableArea(candidate, alarmedAssetIds.has(candidate.assetId)))
		.map((candidate) => candidate.assetId)
	const areaQueries = useQueries({
		queries: areaAssetIds.map((assetId) => ({
			...trpc.routing.reachableArea.queryOptions({ operationId, assetId }),
			refetchInterval: ESTIMATE_REFRESH_MS,
		})),
	})

	// `areaQueries` is a new array on every render: `areaKey` changes when one of its zones does.
	const areaKey = areaAssetIds
		.map((id, index) => `${id}:${areaQueries[index]?.dataUpdatedAt}`)
		.join()

	const { hoveredAssetId, selectedAssetIds, filteredOutAssetIds, dimmed } = params
	// biome-ignore lint/correctness/useExhaustiveDependencies: `areaKey` stands for `areaQueries`
	return useMemo(() => {
		if (candidates.length === 0) return EMPTY_DRAWING
		const focus = { hoveredAssetId, selectedAssetIds, alarmedAssetIds, filteredOutAssetIds, dimmed }
		return buildPositionEstimateDrawing({
			candidates,
			areaByAsset: freshAreas(candidates, areaAssetIds, areaQueries),
			averageSpeedByAsset: new Map(
				(averageSpeeds ?? []).map((row) => [row.assetId, row.speedMetersPerSecond]),
			),
			colorByAsset: params.assetColors,
			...focusSets(candidates, focus),
			now,
		})
	}, [
		candidates,
		areaKey,
		averageSpeeds,
		params.assetColors,
		hoveredAssetId,
		selectedAssetIds,
		alarmedAssetIds,
		filteredOutAssetIds,
		dimmed,
		now,
	])
}

// A zone fetched before the last position arrived belongs to an earlier silence: it is
// dropped, so a new position clears the estimate at once.
function freshAreas(
	candidates: readonly EstimateCandidate[],
	areaAssetIds: readonly string[],
	areaQueries: readonly { data?: ReachableAreaResult; dataUpdatedAt: number }[],
) {
	const capturedAtById = new Map(
		candidates.map((candidate) => [candidate.assetId, candidate.last.lastCapturedAt.getTime()]),
	)
	const areaByAsset = new Map<string, ReachableAreaResult>()
	for (const [index, assetId] of areaAssetIds.entries()) {
		const query = areaQueries[index]
		const capturedAt = capturedAtById.get(assetId) ?? Number.POSITIVE_INFINITY
		if (query?.data && query.dataUpdatedAt > capturedAt) areaByAsset.set(assetId, query.data)
	}
	return areaByAsset
}

// Which zones show, and which estimates fade with their Moyen, by the marker's own rule
// (map-entity-layers.tsx).
function focusSets(
	candidates: readonly EstimateCandidate[],
	focus: Pick<
		PositionEstimatesParams,
		'hoveredAssetId' | 'selectedAssetIds' | 'alarmedAssetIds' | 'filteredOutAssetIds' | 'dimmed'
	>,
) {
	const shownZoneAssetIds = new Set<string>()
	const fadedAssetIds = new Set<string>()
	const hasAnyFocus = focus.selectedAssetIds.size > 0 || (focus.hoveredAssetId ?? null) !== null
	for (const candidate of candidates) {
		const { assetId } = candidate
		const state = {
			hovered: focus.hoveredAssetId === assetId,
			selected: focus.selectedAssetIds.has(assetId),
			alarmed: focus.alarmedAssetIds.has(assetId),
		}
		if (isZoneShown(candidate, state)) shownZoneAssetIds.add(assetId)
		const focused = state.hovered || state.selected
		const calqueDim = focus.dimmed && !state.alarmed
		if ((hasAnyFocus && !focused) || focus.filteredOutAssetIds.has(assetId) || calqueDim) {
			fadedAssetIds.add(assetId)
		}
	}
	return { shownZoneAssetIds, fadedAssetIds }
}
