import { useQuery, useQueryClient } from '@tanstack/react-query'

import { useTRPC } from '../lib/trpc'
import { useFieldRealtimeEvent } from './useFieldRealtimeEvent'

// The Sorties en solo in progress, for whoever answers the Alertes. Read
// like the Alertes (useResponderAlerts): every 15 seconds and on `alert.changed`. Only asked
// once the server said this caller may respond: the others are refused.
export function useResponderSoloOutings(operationId: string, canRespond: boolean) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const queryOptions = trpc.soloOuting.listActive.queryOptions(
		{ operationId },
		{ refetchInterval: 15_000, enabled: canRespond },
	)
	const query = useQuery(queryOptions)

	useFieldRealtimeEvent((event) => {
		if (event.type === 'alert.changed') {
			queryClient.invalidateQueries({ queryKey: queryOptions.queryKey })
		}
	})

	return canRespond ? (query.data ?? []) : []
}

export type ResponderSoloOuting = ReturnType<typeof useResponderSoloOutings>[number]
