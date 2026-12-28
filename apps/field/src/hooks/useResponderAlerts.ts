import { useQuery, useQueryClient } from '@tanstack/react-query'

import { useTRPC } from '../lib/trpc'
import { useFieldRealtimeEvent } from './useFieldRealtimeEvent'
import { useResponderSoloOutings } from './useResponderSoloOutings'

// The Operation's Alertes (and its Sorties en solo) for a Responsable
// d'alerte or an Admin/Éditeur, Moyen or not. Mounted once in MainTabs: the tab badge and the
// screen read the same answer. A crew member gets `canRespond: false` and an empty list. A
// poll backs up the realtime event; In the background for a responder only.
export function useResponderAlerts(operationId: string) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const queryOptions = trpc.alert.listForResponder.queryOptions(
		{ operationId },
		{ refetchInterval: 15_000 },
	)
	const lastKnownCanRespond = queryClient.getQueryData(queryOptions.queryKey)?.canRespond === true
	const query = useQuery({ ...queryOptions, refetchIntervalInBackground: lastKnownCanRespond })
	useFieldRealtimeEvent((event) => {
		if (event.type === 'alert.changed') {
			queryClient.invalidateQueries({ queryKey: queryOptions.queryKey })
		}
	})

	return {
		canRespond: query.data?.canRespond === true,
		alerts: query.data?.alerts ?? [],
		soloOutings: useResponderSoloOutings(operationId, query.data?.canRespond === true),
		isLoading: query.isLoading,
		isError: query.isError && query.data === undefined,
		updatedAt: query.dataUpdatedAt > 0 ? new Date(query.dataUpdatedAt) : null,
		refetch: query.refetch,
	}
}

export type ResponderAlert = ReturnType<typeof useResponderAlerts>['alerts'][number]
