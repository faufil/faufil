import { useQueryClient } from '@tanstack/react-query'
import { useSubscription } from '@trpc/tanstack-react-query'
import { useEffect, useRef } from 'react'

import { useTRPC } from '@/lib/trpc'

import { useRefreshAssetLooks } from './asset-look'
import { createKeyedThrottle } from './keyed-throttle'
import { type ThreadTarget, sameThreadTarget } from './messages-panel-helpers'

// A broadcast read by thirty people at once refetches once a second, not thirty times.
const READ_REFRESH_INTERVAL_MS = 1000

// The Messages panel's one live connection: `onChange` on a new Message or removed file,
// the open fil's mounted read receipts on a read, a Moyen's icon and crew.
export function useMessagesPanelEvents(
	operationId: string,
	selected: ThreadTarget | null,
	onChange: () => void,
) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const refreshAssetLooks = useRefreshAssetLooks(operationId)
	const selectedRef = useRef(selected)
	selectedRef.current = selected
	const throttleRef = useRef(createKeyedThrottle(READ_REFRESH_INTERVAL_MS))
	useEffect(() => {
		const throttle = throttleRef.current
		return () => throttle.cancel()
	}, [])

	function refreshReceipts(thread: ThreadTarget) {
		if (!sameThreadTarget(selectedRef.current, thread)) return
		const { targetType, targetOrganizationId, targetTeamId, targetAssetId } = thread
		const key = [targetType, targetOrganizationId, targetTeamId, targetAssetId].join('|')
		throttleRef.current.run(key, () => {
			queryClient.invalidateQueries({ queryKey: trpc.message.recipients.pathKey() })
		})
	}
	useSubscription(
		trpc.realtime.subscribe.subscriptionOptions(
			{ operationId },
			{
				onData: (event) => {
					if (!refreshAssetLooks(event) && event.type === 'message.read') refreshReceipts(event)
					if (event.type === 'message.created' || event.type === 'message.attachmentRemoved') {
						onChange()
					}
				},
			},
		),
	)
}
