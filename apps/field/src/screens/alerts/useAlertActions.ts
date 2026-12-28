import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'

import type { AlertFollowUp } from '@faufil/domain'

import { settleOwnAlertGesture } from '../../lib/notifications/alert-follow-up'
import { useTRPC } from '../../lib/trpc'

// « Prendre en charge » and « Lever », from the list as from the detail. One
// call at a time: a second tap that lands before the first answer does nothing (the
// pending flag only re-renders after it). `failedId` names the Alerte whose last action
// failed, so the error shows where the tap was.
export function useAlertActions(operationId: string) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [failedId, setFailedId] = useState<string | null>(null)
	const inFlight = useRef(false)

	const listKey = trpc.alert.listForResponder.queryKey({ operationId })
	const options = {
		onSuccess: () => {
			setFailedId(null)
			queryClient.invalidateQueries({ queryKey: listKey })
		},
		onError: (_error: unknown, input: { id: string }) => setFailedId(input.id),
		onSettled: () => {
			inFlight.current = false
		},
	}
	const acknowledge = useMutation(trpc.alert.acknowledge.mutationOptions(options))
	const lift = useMutation(trpc.alert.lift.mutationOptions(options))

	// Once the server took it, this phone stops ringing for that Alerte.
	function run(
		mutation: typeof acknowledge | typeof lift,
		id: string,
		followUp: AlertFollowUp,
		onDone?: () => void,
	) {
		if (inFlight.current) return
		inFlight.current = true
		mutation.mutate(
			{ id },
			{
				onSuccess: () => {
					void settleOwnAlertGesture(id, followUp)
					onDone?.()
				},
			},
		)
	}

	return {
		acknowledge: (id: string) => run(acknowledge, id, 'acknowledged'),
		lift: (id: string, onDone?: () => void) => run(lift, id, 'closed', onDone),
		busy: acknowledge.isPending || lift.isPending,
		failedId,
	}
}

export type AlertActions = ReturnType<typeof useAlertActions>
