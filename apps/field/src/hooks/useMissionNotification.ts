import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import type { LocationReading } from '../lib/location/types'
import { persistMissionContext } from '../lib/mission-context'
import { ensureMissionNotificationChannel } from '../lib/notifications'
import { buildMissionNotification } from '../lib/notifications/mission-notification'
import {
	cancelTrackingNotifications,
	renderTrackingNotifications,
} from '../lib/notifications/tracking-render'
import { useTRPC } from '../lib/trpc'
import { useFieldRealtimeEvent } from './useFieldRealtimeEvent'
import { useTrackingNetwork } from './useTrackingNetwork'

interface Props {
	// `null` when tracking isn't active (no Assignment, or the location disclosure
	// hasn't been acknowledged) — same gate `usePositionTracking` uses. The
	// notification is torn down in that state.
	operationId: string | null
	// Live GPS fix and last successful report time, both owned by
	// `usePositionTracking` at the MainTabs level and threaded in here so the
	// progress bar advances on each fix and the chronometer counts from the last
	// real transmission.
	lastReading: LocationReading | null
	lastReportedAt: Date | null
}

// The foreground half of the persistent status/mission notification.
// Lives in MainTabs (same "polled from the level that survives tab switches"
// precedent as useMessageNotifications/usePoiArrivalNotification): the
// notification must keep reflecting the mission while the user is on any tab.
// The headless task (headless-task.ts) is the half for a stopped app, updating the same
// notification from the persisted context this hook writes.
export function useMissionNotification({ operationId, lastReading, lastReportedAt }: Props) {
	const trpc = useTRPC()
	const { t, i18n } = useTranslation()
	const queryClient = useQueryClient()

	// The permission *request* moved to MainTabs' own single sequencing point.
	useEffect(() => {
		void ensureMissionNotificationChannel(t)
	}, [t])
	// A network change, or a return to the foreground, renders again without waiting for a fix.
	const { online, resumed } = useTrackingNetwork()

	// The ≤15s poll is only the idle fallback — realtime events below refresh it
	// instantly. Reuses the same shape every other field query already polls.
	//
	// /Sentry FIELD-2 — the poll suspends in the background like every other one
	// (`installFocusManager`, App.tsx): reviving it would bring a FIELD-2 producer back.
	// `headless-task.ts` only covers an app that was stopped. While the app lives in
	// the background, `useBackgroundDestinationRefresh` refetches this query on a GPS fix,
	// at most every 30 s, so the notification still follows a new destination.
	const missionContextQuery = trpc.field.missionContext.queryOptions(
		{ operationId: operationId ?? '' },
		{ enabled: operationId !== null, refetchInterval: 15_000 },
	)
	const { data: missionContext } = useQuery(missionContextQuery)

	// Instant refresh on anything that can change the caller's status or
	// destination — a PC dispatch/reassignment, an acknowledge, an arrival, or a
	// status change (resolved down to this user's own Asset on refetch).
	useFieldRealtimeEvent((event) => {
		if (
			event.type === 'poiAssignment.created' ||
			event.type === 'poiAssignment.acknowledged' ||
			event.type === 'poiAssignment.unassigned' ||
			event.type === 'poiAssignment.arrived' ||
			event.type === 'poiAssignment.routeUpdated' ||
			event.type === 'assignment.changed' ||
			event.type === 'asset.updated' ||
			event.type === 'asset.deleted'
		) {
			queryClient.invalidateQueries({ queryKey: missionContextQuery.queryKey })
		}
	})

	// Tear the notification (and stale persisted context) down when tracking stops.
	useEffect(() => {
		if (operationId !== null) return
		void cancelTrackingNotifications()
		void persistMissionContext(null)
	}, [operationId])

	// Persisting is keyed on the context alone. It used to ride along with
	// the render effect below, whose deps include `lastReading`, so every GPS fix
	// rewrote an identical blob to AsyncStorage for the headless task to read back.
	useEffect(() => {
		if (operationId === null || missionContext === undefined) return
		void persistMissionContext(missionContext)
	}, [operationId, missionContext])

	// biome-ignore lint/correctness/useExhaustiveDependencies: `resumed` only asks for a render.
	useEffect(() => {
		if (operationId === null || missionContext === undefined) return
		// The render tears the notification down itself on the `none` variant, and drops
		// updates whose content is unchanged: a GPS fix reaches the OS only when the
		// distance or the progress it moves changes what is written.
		const view = buildMissionNotification(missionContext, lastReading, lastReportedAt)
		void renderTrackingNotifications(view, operationId, t, i18n.language, { online })
	}, [operationId, missionContext, lastReading, lastReportedAt, online, resumed, t, i18n.language])
}
