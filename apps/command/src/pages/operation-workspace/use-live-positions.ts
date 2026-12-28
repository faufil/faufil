import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { useTRPC } from '@/lib/trpc'

import type { LivePosition } from './operation-map-types'
import { useOperationMapRealtimeSync } from './use-operation-map-realtime-sync'

// The current position of every Moyen, kept live by the Operation's subscription.
export function useLivePositions({
	operationId,
	initial,
	invalidatePois,
	invalidateZones,
	invalidateMessages,
}: {
	operationId: string
	initial: readonly LivePosition[] | undefined
	invalidatePois: () => void
	invalidateZones: () => void
	invalidateMessages: () => void
}) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [positions, setPositions] = useState<Record<string, LivePosition>>({})

	// listCurrent seeds first paint, the subscription carries later updates only (no resume):
	// re-seeding on each `initial` change also covers a reconnection.
	useEffect(() => {
		if (!initial) return
		setPositions(Object.fromEntries(initial.map((row) => [row.assetId, row])))
	}, [initial])

	// Single generic subscription per client, dispatched by
	// `event.type` inside the hook. See its own file for the full per-event
	// rationale.
	useOperationMapRealtimeSync({
		operationId,
		trpc,
		queryClient,
		setPositions,
		invalidatePois,
		invalidateZones,
		invalidateMessages,
	})

	// No new event arrives when a source simply stops reporting — re-render
	// periodically so markers still gray out over time.
	const [, forceTick] = useState(0)
	useEffect(() => {
		const interval = setInterval(() => forceTick((tick) => tick + 1), 15_000)
		return () => clearInterval(interval)
	}, [])

	return positions
}
