import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState } from 'react-native'

import { displayFamilyNotification, ensureFamilyNotificationChannels } from '../lib/notifications'
import { type PoiArrival, presentPoiArrival } from '../lib/notifications/poi-arrival'
import { useTRPC } from '../lib/trpc'
import type { MainTabParamList } from '../navigation'
import { useFieldRealtimeEvent } from './useFieldRealtimeEvent'

export type { PoiArrival }

interface Props {
	operationId: string
	// Currently focused bottom tab, read live from MainTabs.tsx's own
	// navigation state. A POI arrival notification routes to the Me tab, so it's
	// suppressed while that tab is on screen (and the app with it).
	activeTab: keyof MainTabParamList
}

// Lives in MainTabs (same precedent as useMessageNotifications), not
// AssetScreen: the notification must fire whichever tab is on screen.
//
// The arrival reaches this phone through three doors, and
// `presentPoiArrival` keeps it to one notification per arrival:
// - this phone's own detection: `usePoiArrivalDetection` calls the returned `notify`
//   at once, network or not;
// - the realtime `poiAssignment.arrived` event for this Moyen's current dispatch (a
//   crewmate's detection or button, or the server's);
// - the push (`push-notifications.ts`), for a phone whose app isn't running.
// `poiAssignment.myCurrent` can't carry the arrival: the server ends the dispatch in
// the same write, so the query answers `null` afterwards. It is only read here to tell
// whether an arrival event is this Moyen's, before the invalidation refetches it.
export function usePoiArrivalNotification({ operationId, activeTab }: Props) {
	const trpc = useTRPC()
	const { t } = useTranslation()
	const queryClient = useQueryClient()
	const destinationQuery = trpc.poiAssignment.myCurrent.queryOptions(
		{ operationId },
		{ refetchInterval: 15_000 },
	)
	const { data: destination } = useQuery(destinationQuery)

	// Read at fire time, not as dependencies: the event decides when to notify. The last
	// dispatch seen is kept through a `null` answer: a poll can land between the
	// server's write and its event, and the event still concerns that dispatch.
	const activeTabRef = useRef(activeTab)
	activeTabRef.current = activeTab
	const lastDispatchIdRef = useRef<string | null>(null)
	const assetIdRef = useRef<string | null>(null)
	if (destination) {
		lastDispatchIdRef.current = destination.id
		assetIdRef.current = destination.assetId
	}

	// The permission request lives in MainTabs; this hook only owns its channel.
	useEffect(() => {
		void ensureFamilyNotificationChannels(t)
	}, [t])

	const notify = useCallback(
		(arrival: PoiArrival) =>
			presentPoiArrival(arrival, {
				display: (id, title, body) =>
					displayFamilyNotification({
						id,
						family: 'destination',
						code: 'POI_ASSIGNMENT_ARRIVED',
						title,
						body,
						data: { target: 'Me' },
					}),
				assetId: assetIdRef.current,
				t,
				activeTab: activeTabRef.current,
				appActive: AppState.currentState === 'active',
			}),
		[t],
	)

	useFieldRealtimeEvent((event) => {
		if (event.type !== 'poiAssignment.arrived') return
		queryClient.invalidateQueries({ queryKey: destinationQuery.queryKey })
		if (event.id !== lastDispatchIdRef.current) return
		notify({ poiAssignmentId: event.id, poiName: event.destinationName })
	})

	return notify
}
