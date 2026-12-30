import type { QueryClient } from '@tanstack/react-query'

import type { OutboxEntry } from './poi-outbox'
import type { useTRPC } from './trpc'

type TrpcProxy = ReturnType<typeof useTRPC>

// The one query each kind's success makes stale, whether the write went out on the fast
// path or off the back of a drain.
export function invalidateForEntry(
	queryClient: QueryClient,
	trpc: TrpcProxy,
	entry: OutboxEntry,
): void {
	switch (entry.kind) {
		case 'poi-create':
			queryClient.invalidateQueries({
				queryKey: trpc.poi.list.queryKey({ operationId: entry.operationId }),
			})
			return
		case 'asset-set-status':
			queryClient.invalidateQueries({
				queryKey: trpc.assignment.myCurrent.queryKey({ operationId: entry.operationId }),
			})
			return
		case 'poi-mark-arrived':
		case 'poi-acknowledge':
		case 'poi-unassign':
		case 'poi-self-assign':
			queryClient.invalidateQueries({
				queryKey: trpc.poiAssignment.myCurrent.queryKey({ operationId: entry.operationId }),
			})
			return
		// The Tournée, the new destination and its route.
		case 'tour-advance':
			for (const queryKey of [
				trpc.tour.list.queryKey({ operationId: entry.operationId }),
				trpc.poiAssignment.myCurrent.queryKey({ operationId: entry.operationId }),
				trpc.poiAssignment.listRoutes.queryKey({ operationId: entry.operationId }),
			]) {
				queryClient.invalidateQueries({ queryKey })
			}
			return
		// What the deposited records changed: positions, messages, Alertes.
		case 'records-deposit':
			for (const queryKey of [
				trpc.position.listMyOrganizationCurrentAssets.queryKey({ operationId: entry.operationId }),
				trpc.message.list.queryKey({ operationId: entry.operationId, kind: 'mine' }),
			]) {
				queryClient.invalidateQueries({ queryKey })
			}
			return
		case 'sos-raise':
		case 'solo-check-in':
		case 'solo-end':
		case 'solo-extend':
			queryClient.invalidateQueries({
				queryKey: trpc.field.missionContext.queryKey({ operationId: entry.operationId }),
			})
			return
		case 'message-send':
			queryClient.invalidateQueries({
				queryKey: trpc.message.list.queryKey({ operationId: entry.operationId, kind: 'mine' }),
			})
			return
	}
}
