import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useTRPC } from '@/lib/trpc'

import { type ThreadTarget, sameThreadTarget, toThreadInputFields } from './messages-panel-helpers'
import { threadTargetKey } from './messages-read-helpers'
import type { ThreadRow } from './messages-row-types'
import { useMarkThreadRead } from './use-mark-thread-read'

// The open thread's unread count, and its marking as read (whole thread at
// once, only while the window is visible). The count places the "Nouveaux messages"
// separator; it is `null` while the thread list hasn't loaded the open thread yet.
export function useOpenThreadRead({
	operationId,
	threads,
	selected,
	enabled,
	threadsQueryKey,
}: {
	operationId: string
	threads: Array<ThreadRow> | undefined
	selected: ThreadTarget | null
	enabled: boolean
	threadsQueryKey: readonly unknown[]
}): number | null {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const markThreadRead = useMutation(trpc.message.markThreadRead.mutationOptions())
	const thread = threads?.find((row) => sameThreadTarget(row, selected)) ?? null

	useMarkThreadRead({
		threadKey: thread ? threadTargetKey(thread) : null,
		unreadCount: thread?.unreadCount ?? 0,
		enabled,
		markThreadRead: (onSettled) => {
			if (!thread) return onSettled(false)
			markThreadRead.mutate(
				{ operationId, ...toThreadInputFields(thread) },
				{
					onSuccess: () =>
						queryClient
							.invalidateQueries({ queryKey: threadsQueryKey })
							.finally(() => onSettled(true)),
					onError: () => onSettled(false),
				},
			)
		},
	})
	return thread ? thread.unreadCount : null
}
