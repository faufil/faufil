import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSubscription } from '@trpc/tanstack-react-query'

import { useTRPC } from '@/lib/trpc'

import { sumUnreadCount } from './messages-thread-helpers'

// Unread total across every fil the caller can read ("Tous" included),
// from the same `message.threads` query as the Messages panel (rule on the server
// side). Kept live on every tab: the panel's own subscription only exists while it
// is mounted, so the rail listens to `message.created` itself.
export function useUnreadMessagesCount(operationId: string): number {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const threadsQuery = trpc.message.threads.queryOptions({ operationId, unreadScope: 'ascending' })
	const { data: threads } = useQuery(threadsQuery)

	useSubscription(
		trpc.realtime.subscribe.subscriptionOptions(
			{ operationId },
			{
				onData: (event) => {
					if (event.type !== 'message.created') return
					queryClient.invalidateQueries({ queryKey: threadsQuery.queryKey })
				},
			},
		),
	)

	return sumUnreadCount(threads ?? [])
}
