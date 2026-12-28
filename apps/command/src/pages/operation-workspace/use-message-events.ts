import { useSubscription } from '@trpc/tanstack-react-query'

import { useTRPC } from '@/lib/trpc'

// The Messages panel refetches on a new Message and on a removed file: a
// removal shows on every open workstation without a reload.
export function useMessageEvents(operationId: string, onChange: () => void) {
	const trpc = useTRPC()
	useSubscription(
		trpc.realtime.subscribe.subscriptionOptions(
			{ operationId },
			{
				onData: (event) => {
					if (event.type === 'message.created' || event.type === 'message.attachmentRemoved') {
						onChange()
					}
				},
			},
		),
	)
}
