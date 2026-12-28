import { useQuery } from '@tanstack/react-query'

import { useTRPC } from '../lib/trpc'

export const OPERATION_POLL_MS = 15_000

// `operation.update` sends no realtime event, so the settings the phone reads from
// `operation.get` (SOS on/off, Sortie en solo, replies in Messages, the Operation's status)
// would otherwise only change on a remount, a foreground return or the network coming back.
// Polled once, here, from MainTabs (mounted for the whole Operation): every other screen
// reads the same query key, so they share this one refresh. Paused in the background by
// `installFocusManager`; a failed read keeps the last known Operation (react-query keeps
// `data` on error), so an offline phone does not lose its SOS button.
export function useLiveOperation(operationId: string) {
	const trpc = useTRPC()
	return useQuery(
		trpc.operation.get.queryOptions({ id: operationId }, { refetchInterval: OPERATION_POLL_MS }),
	)
}
