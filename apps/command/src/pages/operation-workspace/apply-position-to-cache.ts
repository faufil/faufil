import type { QueryClient, QueryKey } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'

import type { useTRPC } from '@/lib/trpc'

import type { LivePosition } from './operation-map-types'

interface PositionEvent {
	type: string
	assetId: string
}

// A position event carries the whole `position.listCurrent` row except
// the joined names, so it is written into the cache. Refetching on each event
// cancelled and restarted the query for every report, one identical call per
// Moyen in the same batch.
export function applyPositionToCache<Event extends PositionEvent>(
	queryClient: QueryClient,
	queryKey: QueryKey,
	{ type: _type, ...position }: Event,
) {
	const rows = queryClient.getQueryData<{ assetId: string }[]>(queryKey)
	if (rows?.some((row) => row.assetId === position.assetId)) {
		queryClient.setQueryData(
			queryKey,
			rows.map((row) => (row.assetId === position.assetId ? { ...row, ...position } : row)),
		)
		return
	}
	// A Moyen's first position: the event has no names, so the row has to be
	// fetched. `cancelRefetch: false` joins a fetch already in flight.
	queryClient.invalidateQueries({ queryKey }, { cancelRefetch: false })
}

// What the live subscription does with positions, kept out of the dispatch switch.
export function livePositionSync(
	queryClient: QueryClient,
	trpc: ReturnType<typeof useTRPC>,
	operationId: string,
	setPositions: Dispatch<SetStateAction<Record<string, LivePosition>>>,
) {
	const queryKey = trpc.position.listCurrent.queryKey({ operationId })
	return {
		// Events are live-only, so a (re)connection reads the list once
		// to pick up the positions missed in between.
		catchUp: () => {
			queryClient.invalidateQueries({ queryKey }, { cancelRefetch: false })
		},
		receive: (event: LivePosition & PositionEvent) => {
			// The event doesn't carry assetName/assetType: resolved
			// from `assets` at render time in OperationMap instead of trying to
			// preserve it here, which left a fresh Asset's very first live update
			// with an empty name (no prior `listCurrent` row to carry it from).
			setPositions((current) => ({ ...current, [event.assetId]: event }))
			applyPositionToCache(queryClient, queryKey, event)
		},
	}
}
