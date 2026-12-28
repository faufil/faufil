import { useQueryClient } from '@tanstack/react-query'

import { type RouterOutputs, useTRPC } from '@/lib/trpc'

type RealtimeEvent = RouterOutputs['realtime']['subscribe'] extends AsyncIterable<infer E>
	? E
	: never

// The Journal codes after which the panel and « Ajouter des personnes » reload.
const PEOPLE_CODES = new Set([
	'OPERATION_MEMBER_ADDED',
	'OPERATION_MEMBER_REMOVED',
	'OPERATION_MEMBER_ROLE_CHANGED',
	'OPERATION_JOIN_LINK_JOINED',
	'OPERATION_INVITATION_ACCEPTED',
	'OPERATION_INVITATION_DECLINED',
	'OPERATION_INVITATION_SENT',
])

// Also on `assignment.changed`. A QR code revoked elsewhere is no longer shown.
export function usePeopleEvents(operationId: string) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const invalidate = (queryKey: readonly unknown[]) =>
		void queryClient.invalidateQueries({ queryKey })

	return (event: RealtimeEvent) => {
		const code = event.type === 'logEntry.created' ? event.code : null
		if (event.type === 'assignment.changed' || (code && PEOPLE_CODES.has(code))) {
			invalidate(trpc.operationMember.list.queryKey({ operationId }))
			invalidate(trpc.operationInvitation.list.queryKey({ operationId }))
		}
		if (code === 'OPERATION_JOIN_LINK_REVOKED') {
			invalidate(trpc.operationJoinLink.list.queryKey({ operationId }))
		}
	}
}
