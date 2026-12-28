import { useMemo } from 'react'

import type { RouterOutputs } from '@/lib/trpc'

import {
	type DispatchProgress,
	type DispatchProgressDestination,
	computeDispatchProgress,
} from './dispatch-progress'

type AssetRow = RouterOutputs['asset']['list'][number]
type AssetPositionRow = RouterOutputs['position']['listCurrent'][number]
type PoiRow = RouterOutputs['poi']['list'][number]
type PoiAssignmentRouteRow = RouterOutputs['poiAssignment']['listRoutes'][number]
type ActivePoiAssignmentRow = RouterOutputs['poiAssignment']['listActive'][number]

function resolveTargetAssetDestination(
	targetAssetId: string,
	assetById: Map<string, AssetRow>,
	positionByAsset: Map<string, AssetPositionRow>,
): DispatchProgressDestination | undefined {
	const targetAsset = assetById.get(targetAssetId)
	if (!targetAsset) return undefined
	return {
		name: targetAsset.name,
		kind: 'asset',
		position: positionByAsset.get(targetAssetId),
	}
}

function resolvePoiDestination(
	poiId: string | null,
	poiById: Map<string, PoiRow>,
): DispatchProgressDestination | undefined {
	const poi = poiId ? poiById.get(poiId) : undefined
	if (!poi) return undefined
	return {
		name: poi.name,
		kind: 'poi',
		position: poi.lat != null && poi.lon != null ? { lat: poi.lat, lon: poi.lon } : undefined,
	}
}

// The dispatch progress row's per-Asset Map, rebuilt only when one of its
// inputs actually changes rather than recomputed per row on every render. Reuses
// the panel's own `activeAssignmentByAsset` and `positionByAsset` (already built
// there for other rows, e.g. the freshness dot) instead of rebuilding them a
// second time here.
export function useDispatchProgress(params: {
	assets: AssetRow[]
	activeAssignmentByAsset: Map<string, ActivePoiAssignmentRow>
	poiAssignmentRoutes: PoiAssignmentRouteRow[] | undefined
	positionByAsset: Map<string, AssetPositionRow>
	pois: PoiRow[] | undefined
}): Map<string, DispatchProgress | null> {
	const { assets, activeAssignmentByAsset, poiAssignmentRoutes, positionByAsset, pois } = params

	return useMemo(() => {
		const latestRouteByAssignment = new Map(
			(poiAssignmentRoutes ?? []).map((route): [string, PoiAssignmentRouteRow] => [
				route.poiAssignmentId,
				route,
			]),
		)
		const poiById = new Map((pois ?? []).map((poi): [string, PoiRow] => [poi.id, poi]))
		const assetById = new Map(assets.map((asset): [string, AssetRow] => [asset.id, asset]))

		const result = new Map<string, DispatchProgress | null>()
		for (const asset of assets) {
			const assignment = activeAssignmentByAsset.get(asset.id)
			if (!assignment) {
				result.set(asset.id, null)
				continue
			}
			const route = latestRouteByAssignment.get(assignment.id)
			const position = positionByAsset.get(asset.id)
			// The destination is polymorphic: a fixed POI, or another
			// Asset in motion. Resolved here into the one shape computeDispatchProgress
			// needs, indifferent to which branch produced it.
			const destination = assignment.targetAssetId
				? resolveTargetAssetDestination(assignment.targetAssetId, assetById, positionByAsset)
				: resolvePoiDestination(assignment.poiId, poiById)

			result.set(asset.id, computeDispatchProgress({ assignment, route, position, destination }))
		}
		return result
	}, [assets, activeAssignmentByAsset, poiAssignmentRoutes, positionByAsset, pois])
}
