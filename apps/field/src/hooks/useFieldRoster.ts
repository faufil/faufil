import { useQuery, useQueryClient } from '@tanstack/react-query'

import { useTRPC } from '../lib/trpc'
import { useFieldRealtimeEvent } from './useFieldRealtimeEvent'

// A server older than this list answers NOT_FOUND: the list is then empty, with no error
// shown and no failed request counted against the connection.
function isMissingProcedure(error: unknown): boolean {
	const data = (error as { data?: { code?: unknown } } | null)?.data
	return data?.code === 'NOT_FOUND'
}

// « Sur le terrain »: the crews (one row per person) and the Moyens nobody is on. The 15 s
// poll is a fallback for a missed signal; any Asset, Team or Affectation change in the
// Operation refetches both at once.
const NO_UNCREWED: never[] = []

export function useFieldRoster(operationId: string) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const rosterQuery = trpc.assignment.listMyOrganizationRoster.queryOptions(
		{ operationId },
		{ refetchInterval: 15_000 },
	)
	const uncrewedOptions = trpc.assignment.listMyOrganizationUncrewedAssets.queryOptions(
		{ operationId },
		{ refetchInterval: 15_000 },
	)
	const fetchUncrewed = uncrewedOptions.queryFn
	const uncrewedQuery = {
		...uncrewedOptions,
		queryFn: async (context: Parameters<NonNullable<typeof fetchUncrewed>>[0]) => {
			try {
				return fetchUncrewed ? await fetchUncrewed(context) : []
			} catch (error) {
				if (isMissingProcedure(error)) return []
				throw error
			}
		},
	}
	const rosterResult = useQuery(rosterQuery)
	const { data: uncrewed } = useQuery(uncrewedQuery)

	useFieldRealtimeEvent((event) => {
		if (
			event.type === 'asset.created' ||
			event.type === 'asset.updated' ||
			event.type === 'asset.deleted' ||
			event.type === 'team.created' ||
			event.type === 'team.updated' ||
			event.type === 'team.deleted' ||
			event.type === 'assignment.changed'
		) {
			queryClient.invalidateQueries({ queryKey: rosterQuery.queryKey })
			queryClient.invalidateQueries({ queryKey: uncrewedQuery.queryKey })
		}
	})

	const refetch = () => {
		void queryClient.refetchQueries({ queryKey: rosterQuery.queryKey })
		void queryClient.refetchQueries({ queryKey: uncrewedQuery.queryKey })
	}
	return { rosterResult, uncrewed: uncrewed ?? NO_UNCREWED, refetch }
}
