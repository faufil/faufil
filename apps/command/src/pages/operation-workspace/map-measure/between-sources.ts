import { STALE_AFTER_MS } from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { useMemo } from 'react'

import type { AssetTypeRow } from '@/components/type-dialogs'
import { useTRPC } from '@/lib/trpc'

import type { AssetRow, AssetStatusRow, LivePosition } from '../operation-map-types'
import type { BetweenAsset } from './between-assets-model'
import type { RunTravelTimes } from './use-between-travel-times'
import type { RunTowardTimes } from './use-toward-travel-times'

// What « Entre moyens » reads from the Operation: its Moyens, and the server
// calls, toward every Moyen and toward a target.

export type BetweenSources = {
	positions: Record<string, LivePosition>
	assets: AssetRow[]
	statuses: AssetStatusRow[]
	assetTypes: AssetTypeRow[]
	// Hidden by the Pilotage filters.
	filteredOutAssetIds: ReadonlySet<string>
}

// The Moyens shown on the map with a position, Pilotage filters included. Hors service is
// left out, as for the Répartition.
export function shownBetweenAssets(sources: BetweenSources, now: number): BetweenAsset[] {
	const outOfService = new Set(
		sources.statuses.filter((status) => status.code === 'out_of_service').map(({ id }) => id),
	)
	const profiles = new Map(sources.assetTypes.map((type) => [type.id, type.profile]))
	return sources.assets.flatMap((asset): BetweenAsset[] => {
		const position = sources.positions[asset.id]
		if (!position || sources.filteredOutAssetIds.has(asset.id)) return []
		if (asset.statusId && outOfService.has(asset.statusId)) return []
		const seenAt = new Date(position.lastCapturedAt)
		const { lat, lon } = position
		const stale = now - seenAt.getTime() > STALE_AFTER_MS
		const profile = profiles.get(asset.assetTypeId)
		return [{ id: asset.id, name: asset.name, lat, lon, stale, seenAt, profile }]
	})
}

// The server calls, bound to the Operation: toward every Moyen, and toward a target.
export function useTravelTimesCalls(operationId: string): {
	run: RunTravelTimes
	runToward: RunTowardTimes
} {
	const trpc = useTRPC()
	const { mutateAsync } = useMutation(trpc.mapMeasure.travelTimes.mutationOptions())
	return useMemo(
		() => ({
			run: (assetIds) => mutateAsync({ operationId, assetIds }),
			runToward: (input) => mutateAsync({ operationId, ...input }),
		}),
		[mutateAsync, operationId],
	)
}
