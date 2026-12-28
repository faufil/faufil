import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'

import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import type { AssetSheetNowData } from './asset-sheet-types'

type Poi = RouterOutputs['poi']['list'][number]
type RealtimeEvent = RouterOutputs['realtime']['subscribe'] extends AsyncIterable<infer E>
	? E
	: never
type PoiType = RouterOutputs['poiType']['list'][number]

// When the Moyen's ongoing Pause began, read from the Journal while it lasts.
// Undefined until read, null when the Journal has no start (a Moyen created Indisponible).
// The Journal entry lands after the status: `usePausedSinceEvents` reads it again then.
export function usePausedSince({
	operationId,
	assetId,
	paused,
}: {
	operationId: string
	assetId: string
	paused: boolean
}): Date | null | undefined {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const input = useMemo(() => ({ operationId, assetId }), [operationId, assetId])
	const { data } = useQuery({ ...trpc.assetSheet.pausedSince.queryOptions(input), enabled: paused })
	// A resumed Moyen forgets its Pause, so the next one never shows the old time.
	useEffect(() => {
		if (paused) return
		queryClient.removeQueries({ queryKey: trpc.assetSheet.pausedSince.queryKey(input) })
	}, [paused, queryClient, trpc, input])
	if (!paused || !data) return undefined
	return data.since ? new Date(data.since) : null
}

// Pilotage's realtime channel (use-equipes-realtime.ts): a new status in the Journal reads
// the Pause again. No channel of its own: each one holds a connection of the browser.
export function usePausedSinceEvents(operationId: string) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	return (event: RealtimeEvent) => {
		if (event.type !== 'logEntry.created' || event.code !== 'ASSET_STATUS_CHANGED') return
		if (!event.targetId) return
		void queryClient.invalidateQueries({
			queryKey: trpc.assetSheet.pausedSince.queryKey({ operationId, assetId: event.targetId }),
		})
	}
}

// The Type of the POI a Dépêche heads to, for its icon; null for a Moyen or an unknown POI.
export function destinationPoiType(
	poiId: string | null,
	pois: ReadonlyArray<Pick<Poi, 'id' | 'poiTypeId'>> | undefined,
	poiTypes: ReadonlyArray<Pick<PoiType, 'id' | 'name' | 'icon' | 'color'>> | undefined,
): NonNullable<AssetSheetNowData['destination']>['poiType'] {
	const poi = poiId ? pois?.find((candidate) => candidate.id === poiId) : undefined
	const type = poi && poiTypes?.find((candidate) => candidate.id === poi.poiTypeId)
	return type ? { name: type.name, icon: type.icon, color: type.color } : null
}

// How much of the way is done, from the distance left and the one at departure.
export function progressOf(left: number | null, initial: number | null): number | null {
	if (left == null || initial == null || initial <= 0) return null
	return Math.min(1, Math.max(0, 1 - left / initial))
}
