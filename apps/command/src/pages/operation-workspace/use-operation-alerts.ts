import type { OperationRole } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSubscription } from '@trpc/tanstack-react-query'
import { useState } from 'react'

import { useTRPC } from '@/lib/trpc'

import { type AlertRow, splitAlerts } from './alert-presentation'
import { useCanRespondToAlerts } from './use-can-respond-to-alerts'

export type AlertsAccess = {
	myMembership: { userId: string; role: OperationRole } | null
	canManageOps: boolean
}

// The live register of the Operation's Alertes and its two gestures, for the
// banner of either layout. Only Admin, Éditeur and the Responsables d'alerte read it.
export function useOperationAlerts(operationId: string, access: AlertsAccess) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [liftTarget, setLiftTarget] = useState<AlertRow | null>(null)
	const enabled = useCanRespondToAlerts(operationId, access.myMembership)

	const listKey = trpc.alert.listForOperation.queryKey({ operationId })
	const { data } = useQuery({
		...trpc.alert.listForOperation.queryOptions({ operationId }),
		enabled,
	})

	// Its own subscription: Paramètres and the other non-map tabs never mount the map's
	// realtime sync, and an Alerte must reach the operator on every tab.
	useSubscription(
		trpc.realtime.subscribe.subscriptionOptions(
			{ operationId },
			{
				enabled,
				onData: (event) => {
					if (event.type !== 'alert.changed') return
					queryClient.invalidateQueries({ queryKey: listKey })
					queryClient.invalidateQueries({
						queryKey: trpc.soloOuting.listActive.queryKey({ operationId }),
					})
				},
			},
		),
	)

	const refresh = () => queryClient.invalidateQueries({ queryKey: listKey })
	const acknowledge = useMutation(trpc.alert.acknowledge.mutationOptions({ onSuccess: refresh }))
	const lift = useMutation(
		trpc.alert.lift.mutationOptions({
			onSuccess: () => {
				setLiftTarget(null)
				return refresh()
			},
		}),
	)

	const active = enabled && data ? splitAlerts(data).active : []
	return {
		active,
		busy: acknowledge.isPending || lift.isPending,
		acknowledge: (alert: AlertRow) => acknowledge.mutate({ id: alert.id }),
		liftTarget,
		setLiftTarget,
		liftPending: lift.isPending,
		confirmLift: () => {
			if (liftTarget && !lift.isPending) lift.mutate({ id: liftTarget.id })
		},
	}
}

export type OperationAlerts = ReturnType<typeof useOperationAlerts>

/** Where the Alerte was last seen, for « Voir »: its last position, when it has one. */
export function alertPoint(alert: AlertRow): { lat: number; lon: number } | null {
	return alert.lastLat !== null && alert.lastLon !== null
		? { lat: alert.lastLat, lon: alert.lastLon }
		: null
}
