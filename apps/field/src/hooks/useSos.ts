import { generateId } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'

import { sosButtonShown } from '../lib/sos-button'
import type { SosView } from '../lib/sos-state'
import { useTRPC } from '../lib/trpc'
import type { FieldOutboxApi } from './useFieldOutbox'
import { useFieldRealtimeEvent } from './useFieldRealtimeEvent'
import { useKnownSos } from './useKnownSos'
import { useOwnSos } from './useOwnSos'
import { type SosDelivery, deliveryOf } from './useSosHold'
import { type SosLiftedNoticeApi, useSosLiftedNotice } from './useSosLiftedNotice'

interface Props {
	operationId: string
	outbox: FieldOutboxApi
	// The Pause, ended on the phone the moment the SOS is triggered: a plain
	// local native call (`usePositionTracking`'s `resumeNow`), so it works with no network,
	// without waiting for the server's answer.
	resumeTrackingNow: () => void
	// The server answered this crew member holds no Moyen: no button (it would refuse).
	noAsset?: boolean
}

export interface SosApi {
	view: SosView
	// False while no SOS is possible at all: the button is then absent, not greyed out.
	enabled: boolean
	// The trigger. Resolves with what the server has of it; never throws.
	raise: () => Promise<SosDelivery>
	lift: (alertId: string) => Promise<void>
	liftFailed: boolean
	dismissRefused: (entryId: string) => Promise<void>
	// The coordination lifted this person's SOS (shown only once no SOS stands).
	liftedNotice: SosLiftedNoticeApi
}

// The crew member's SOS, from the phone: send (outbox when the Liaison is
// down), end the Pause locally, show the standing state, lift. Mounted once
// in MainTabs, so the standing state is visible on every tab.
export function useSos({ operationId, outbox, resumeTrackingNow, noAsset = false }: Props): SosApi {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { data: operation } = useQuery(trpc.operation.get.queryOptions({ id: operationId }))
	const knownSosOn = useKnownSos(operationId, operation) // While the server is out of reach

	// Same query (same key) `useMissionNotification` already polls — a cache hit.
	const missionContextQuery = trpc.field.missionContext.queryOptions({ operationId })
	const missionContext = useQuery({ ...missionContextQuery, refetchInterval: 15_000 })

	// A lift or an acknowledge made elsewhere reaches the phone in seconds (`alert.changed`).
	useFieldRealtimeEvent((event) => {
		if (event.type === 'alert.changed') {
			queryClient.invalidateQueries({ queryKey: missionContextQuery.queryKey })
		}
	})

	const liftedNotice = useSosLiftedNotice()
	const [liftFailed, setLiftFailed] = useState(false)
	const [refused, setRefused] = useState(false)
	const liftMutation = useMutation(
		trpc.alert.lift.mutationOptions({
			onSuccess: () => {
				setLiftFailed(false)
				queryClient.invalidateQueries({ queryKey: missionContextQuery.queryKey })
			},
			onError: () => setLiftFailed(true),
		}),
	)

	const raise = useCallback(async () => {
		// Before anything is sent: a SOS triggered in a dead zone must still bring the
		// location back, and only the local phone can do that.
		resumeTrackingNow()
		setRefused(false)
		liftedNotice.dismiss()
		const outcome = await outbox.submit({
			kind: 'sos-raise',
			id: generateId(),
			operationId,
			createdAt: Date.now(),
			status: 'pending',
			attempts: 0,
		})
		const delivery = deliveryOf(outcome)
		// A refusal is never queued, so `view` cannot read it from the outbox.
		if (delivery === 'refused') setRefused(true)
		return delivery
	}, [operationId, outbox, resumeTrackingNow, liftedNotice.dismiss])

	const lift = useCallback(
		async (alertId: string) => {
			setLiftFailed(false)
			await liftMutation.mutateAsync({ id: alertId }).catch(() => undefined)
		},
		[liftMutation],
	)

	const resolved = useOwnSos(operationId, missionContext, outbox.entries)
	const view: SosView =
		resolved.kind === 'none' && refused ? { kind: 'refused', entryId: '' } : resolved

	const dismissRefused = useCallback(
		async (entryId: string) => {
			setRefused(false)
			if (entryId) await outbox.dismiss(entryId)
		},
		[outbox],
	)

	return {
		view,
		enabled: sosButtonShown(operation, view, noAsset, knownSosOn),
		raise,
		lift,
		liftFailed,
		dismissRefused,
		liftedNotice: {
			shown: liftedNotice.shown && view.kind === 'none',
			dismiss: liftedNotice.dismiss,
		},
	}
}
