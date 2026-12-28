import { generateId } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState } from 'react'

import {
	cancelSoloNotifications,
	cancelStaleSoloNotifications,
} from '../lib/notifications/solo-outing'
import { readPoiOutbox } from '../lib/poi-outbox-store'
import { claimSoloAnswers } from '../lib/solo-answer'
import {
	alarmNotificationIds,
	effectiveSchedule,
	planReminders,
	reminderNotificationId,
} from '../lib/solo-outing-schedule'
import {
	type SoloStartFailure,
	classifySoloStartFailure,
	soloStartOffered,
} from '../lib/solo-start'
import { useTRPC } from '../lib/trpc'
import type { AnnounceFailure, SoloOutingApi, SoloStartInput } from './soloOutingTypes'
import { useCheckInPendingShown } from './useCheckInPendingShown'
import { useCurrentOuting } from './useCurrentOuting'
import type { FieldOutboxApi } from './useFieldOutbox'
import { useFieldRealtimeEvent } from './useFieldRealtimeEvent'
import { useSoloClosure } from './useSoloClosure'
import { useSoloExtend } from './useSoloExtend'
import { useSoloNotificationAnswer } from './useSoloNotificationAnswer'
import { useSoloOutingAwake } from './useSoloOutingAwake'
import { useSoloReminders } from './useSoloReminders'

interface Props {
	operationId: string
	outbox: FieldOutboxApi
	// This crew member holds no Moyen: no « Partir en solo » (a running Sortie stays).
	noAsset: boolean
	notificationsGranted: boolean
}

export type { AnnounceFailure, SoloOutingApi, SoloStartInput } from './soloOutingTypes'

// The Sortie en solo on the phone (mounted once in MainTabs): the Check-in goes
// through the outbox, the reminders ring offline, the PC's changes come with
// `field.missionContext` (or `alert.changed`). « Prolonger », see useSoloExtend.
export function useSoloOuting(props: Props): SoloOutingApi {
	const { operationId, outbox, noAsset } = props
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const operationQuery = useQuery(trpc.operation.get.queryOptions({ id: operationId }))
	const operation = operationQuery.data

	const missionContextQuery = trpc.field.missionContext.queryOptions({ operationId })
	const { data: missionContext } = useQuery({ ...missionContextQuery, refetchInterval: 15_000 })

	useFieldRealtimeEvent((event) => {
		if (event.type === 'alert.changed') {
			queryClient.invalidateQueries({ queryKey: missionContextQuery.queryKey })
		}
	})

	const outing = useCurrentOuting(operationId, missionContext)
	const outingId = outing?.id ?? null
	// The answer given here until `lastCheckInAt` catches up (the outbox keeps it on restart).
	const [localCheckIn, setLocalCheckIn] = useState<{ outingId: string; at: number } | null>(null)
	const answeredAt = Math.max(
		localCheckIn && localCheckIn.outingId === outingId ? localCheckIn.at : 0,
		...outbox.entries.map((entry) =>
			entry.kind === 'solo-check-in' && entry.soloOutingId === outingId && entry.status !== 'failed'
				? entry.capturedAt
				: 0,
		),
	)

	const checkInPending = useCheckInPendingShown(outbox.entries, outingId)
	const endQueued = outbox.entries.some(
		(entry) =>
			entry.kind === 'solo-end' && entry.operationId === operationId && entry.status !== 'failed',
	)
	// A refused end (`failed`) is not pending. `endQueued` reads the outbox: it outlives the Sortie.
	const endEntries = outbox.entries.filter(
		(entry) => entry.kind === 'solo-end' && entry.soloOutingId === outingId,
	)
	const [endedId, setEndedId] = useState<string | null>(null)
	const endRefused = endEntries.some((entry) => entry.status === 'failed')
	const endAsked =
		endEntries.some((entry) => entry.status !== 'failed') ||
		(outingId !== null && endedId === outingId && !endRefused)
	// The closure ends the Sortie on the server: its reminders go at once.
	const { endPending, endedByClosure } = useSoloClosure(outingId, endAsked, operationQuery)

	const plan = useMemo(
		() => (outing ? planReminders(outing, answeredAt > 0 ? new Date(answeredAt) : null) : null),
		[outing, answeredAt],
	)

	const refresh = useCallback(
		() => queryClient.invalidateQueries({ queryKey: missionContextQuery.queryKey }),
		[queryClient, missionContextQuery.queryKey],
	)

	const [startFailure, setStartFailure] = useState<SoloStartFailure | null>(null)
	const startMutation = useMutation(trpc.soloOuting.start.mutationOptions({ onSuccess: refresh }))
	const [announceFailed, setAnnounceFailed] = useState<AnnounceFailure | null>(null)
	const announceMutation = useMutation(
		trpc.soloOuting.announceNoNetwork.mutationOptions({ onSuccess: refresh }),
	)

	const reminders = useSoloReminders({ ...props, outingId, plan, endPending })
	const extension = useSoloExtend(outing, operationId, outbox)
	// Triggers left by a Sortie that ended while the app was closed.
	const loaded = missionContext !== undefined
	const serverOutingId = missionContext?.soloOuting?.id ?? null
	useSoloOutingAwake({ outingId, endPending, loaded })
	useEffect(() => {
		if (loaded) void cancelStaleSoloNotifications(operationId, serverOutingId)
	}, [loaded, operationId, serverOutingId])

	// No Sortie any more (ended here, queued, or from the PC): nothing may ring.
	const [scheduledFor, setScheduledFor] = useState<string | null>(null)
	useEffect(() => {
		if (outingId !== null) {
			setScheduledFor(outingId)
			return
		}
		if (scheduledFor === null || missionContext === undefined) return
		void cancelSoloNotifications([
			reminderNotificationId(scheduledFor),
			...alarmNotificationIds(scheduledFor),
		])
		setScheduledFor(null)
	}, [outingId, scheduledFor, missionContext])

	const checkIn = useCallback(
		async (at: number = Date.now()) => {
			if (!outing) return
			// Locally first: the alarm must stop ringing at the answer, network or not.
			setLocalCheckIn({ outingId: outing.id, at })
			await cancelSoloNotifications(alarmNotificationIds(outing.id))
			await outbox.submit({
				kind: 'solo-check-in',
				id: generateId(),
				operationId,
				soloOutingId: outing.id,
				capturedAt: at,
				createdAt: Date.now(),
				status: 'pending',
				attempts: 0,
			})
		},
		[outing, operationId, outbox],
	)

	useEffect(() => claimSoloAnswers(operationId), [operationId])
	useSoloNotificationAnswer(outingId, checkIn)

	const end = useCallback(async () => {
		if (!outing) return
		const now = Date.now()
		// The reminders follow `endPending`: gone while the end waits, kept if it is refused.
		const result = await outbox.submit({
			kind: 'solo-end',
			id: generateId(),
			operationId,
			soloOutingId: outing.id,
			createdAt: now,
			status: 'pending',
			attempts: 0,
		})
		if (result.kind === 'sent' || (result.kind === 'queued' && result.accepted)) {
			setEndedId(outing.id)
		}
	}, [outing, operationId, outbox])

	const start = useCallback(
		async (input: SoloStartInput) => {
			setStartFailure(null)
			try {
				await startMutation.mutateAsync({ operationId, ...input })
				return true
			} catch (error) {
				setStartFailure(classifySoloStartFailure(error))
				return false
			}
		},
		[operationId, startMutation],
	)

	const announceNoNetwork = useCallback(
		async (durationMinutes: number) => {
			if (!outing) return false
			setAnnounceFailed(null)
			// A Check-in delivered after the announcement would end the absence: it leaves first.
			await outbox.drain()
			const stillQueued = readPoiOutbox().some(
				(entry) =>
					entry.kind === 'solo-check-in' &&
					entry.soloOutingId === outing.id &&
					entry.status !== 'failed',
			)
			if (stillQueued) {
				setAnnounceFailed('check-in-pending')
				return false
			}
			try {
				await announceMutation.mutateAsync({ id: outing.id, durationMinutes })
				// The announced absence is a newer deadline than any answer kept on this phone.
				setLocalCheckIn(null)
				return true
			} catch {
				setAnnounceFailed('unreachable')
				return false
			}
		},
		[outing, outbox, announceMutation],
	)

	return {
		...reminders,
		...extension,
		enabled: soloStartOffered(operation, noAsset),
		defaults: {
			checkInIntervalMinutes: operation?.soloCheckInIntervalMinutes ?? 60,
			graceMinutes: operation?.soloGraceMinutes ?? 5,
		},
		outing: endPending ? null : outing,
		nextReminderAt: plan?.reminderAt ?? null,
		nextReminderKind: plan?.kind ?? null,
		alarmAt: plan?.alarmAt ?? null,
		noNetworkUntil: outing
			? effectiveSchedule(outing, answeredAt > 0 ? new Date(answeredAt) : null).noNetworkUntil
			: null,
		checkInPending,
		endQueued,
		endedByClosure,
		startFailure,
		announceFailed,
		start,
		checkIn: () => checkIn(),
		announceNoNetwork,
		end,
	}
}
