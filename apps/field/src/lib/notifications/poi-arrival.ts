// One notification per arrival and per phone. An arrival can
// reach the same phone through three doors: its own proximity detection (works offline),
// the realtime `poiAssignment.arrived` event (a crewmate's or the server's detection), and
// the push. All three key on the POI Assignment id, through the same string the server
// puts in the push payload's `collapseKey` (and in APNs' `apns-collapse-id`).
import { poiArrivalCollapseKey, tripNotificationKey } from '@faufil/domain'

import type { MainTabParamList } from '../../navigation'
import { type ArrivalSignal as PoiArrival, signalArrival } from '../arrival-signal'
import { shouldSuppressNotification } from '../notification-suppression'
import { notificationKeySeenBefore } from './shown-notification-keys'
import { tripEventShows } from './trip-sequence'

export { poiArrivalCollapseKey, type PoiArrival }

// Records the key and tells whether it had been seen (shown-notification-keys.ts).
export function poiArrivalSeenBefore(collapseKey: string): boolean {
	return notificationKeySeenBefore(collapseKey)
}

// "Je suis arrivé" pressed on this phone: a gesture, so its author gets no notification
// (the realtime event that follows finds the key already seen), only the map's message.
export function presentOwnPoiArrival(arrival: PoiArrival): void {
	signalArrival(arrival)
	poiArrivalSeenBefore(poiArrivalCollapseKey(arrival.poiAssignmentId))
}

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface PresentPoiArrivalDeps {
	display: (id: string, title: string, body: string) => Promise<void>
	// The Moyen: its trip notification is the one the arrival replaces. Unknown (no
	// destination read yet): the arrival shows under its own key.
	assetId?: string | null
	t: Translate
	activeTab: keyof MainTabParamList
	appActive: boolean
}

// The map's « Arrivé à … » (deduplicated by `signalArrival`), then the arrival
// notification unless this phone already showed one for this arrival. The push without the
// name says « Arrivée »; the name comes with the server's later text. Suppressed (but still
// recorded) while the "Moi" tab is on screen with the app in the foreground.
export function presentPoiArrival(arrival: PoiArrival, deps: PresentPoiArrivalDeps): void {
	signalArrival(arrival)
	const key = poiArrivalCollapseKey(arrival.poiAssignmentId)
	if (poiArrivalSeenBefore(key)) return
	// A late arrival does not replace the newer destination that superseded it.
	if (!tripEventShows('arrival', arrival.poiAssignmentId)) return
	if (shouldSuppressNotification(deps.activeTab, 'Me', deps.appActive)) return
	// One text whichever door brought it: the push's, with the point's name.
	void deps.display(
		deps.assetId ? tripNotificationKey(deps.assetId) : key,
		deps.t('field.notifications.arrivalTitle', { poiName: arrival.poiName }),
		deps.t('field.notifications.push.arrival.body'),
	)
}
