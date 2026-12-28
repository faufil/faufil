import { generateId } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { useTRPC } from '../lib/trpc'
import type { MainTabParamList } from '../navigation'
import { useAppStateActive } from './useAppStateActive'
import type { FieldOutboxApi } from './useFieldOutbox'

// The tabs that actually put the active destination in front of the crew:
// both render a MissionBanner carrying it (AssetScreen on "Me", MapScreen on
// "Map"). Messages/More never show it, so being on those tabs is not "seen".
const DESTINATION_TABS: ReadonlyArray<keyof MainTabParamList> = ['Map', 'Me']

interface Props {
	operationId: string
	// Currently focused bottom tab, read live from MainTabs.tsx's own
	// navigation state (same source usePoiArrivalNotification/useMessageNotifications
	// already consume).
	activeTab: keyof MainTabParamList
	// The shared field outbox (owned by MainTabs): an automatic
	// acknowledgement fired in a dead zone must not be lost either.
	outbox: FieldOutboxApi
}

// Automatic acknowledgement ("J'ai vu"). The manual button was field-
// perceived as a validation step nobody performed; there was never any technical
// gate behind it (dispatch is routed the instant App PC creates it). So the
// acknowledgement is now posted by the client the moment the crew actually sees
// the active destination on screen — guaranteeing it was seen without depending
// on a tap.
//
// Lives in MainTabs (same precedent as usePoiArrivalNotification), not
// AssetScreen: the destination banner is shown on both the Map and Me tabs, and
// the ack must fire from whichever the crew is actually looking at. Polls the
// exact same `poiAssignment.myCurrent` query those screens already poll every 15s
// (identical queryKey/args) — TanStack Query shares one cache/interval across
// every mounted consumer, so this is not a second poll.
//
// "Seen" = the app is foreground (`useAppStateActive`) AND the focused tab is one
// that renders the destination (`DESTINATION_TABS`). If the app was backgrounded
// or on Messages/More when the dispatch landed, `appActive`/`activeTab` are effect
// dependencies, so the ack fires on the next foreground/tab change that actually
// puts the destination on screen — not before.
export function usePoiAcknowledgeOnView({ operationId, activeTab, outbox }: Props) {
	const trpc = useTRPC()
	const appActive = useAppStateActive()

	const { data: destination } = useQuery(
		trpc.poiAssignment.myCurrent.queryOptions({ operationId }, { refetchInterval: 15_000 }),
	)

	// Fire once per destination id (keyed on id, not a plain boolean, so a *new*
	// dispatch mid-session re-arms naturally). Set optimistically before submitting —
	// same fire-once pattern as AssetScreen's auto-arrival effect; the server
	// mutation is idempotent and crew-scoped, so a lost call is harmless (the 15s
	// poll and the banner still stand) and never double-posts.
	const acknowledgedIdRef = useRef<string | null>(null)
	useEffect(() => {
		if (!appActive) return
		if (!DESTINATION_TABS.includes(activeTab)) return
		if (!destination || destination.acknowledgedAt) return
		if (acknowledgedIdRef.current === destination.id) return
		acknowledgedIdRef.current = destination.id
		// Through the shared outbox now: fired silently, same as
		// before this ticket (no visible "en attente" feedback for an automatic action).
		void outbox.submit({
			id: generateId(),
			kind: 'poi-acknowledge',
			operationId,
			poiAssignmentId: destination.id,
			createdAt: Date.now(),
			status: 'pending',
			attempts: 0,
		})
	}, [appActive, activeTab, destination, operationId, outbox])
}
