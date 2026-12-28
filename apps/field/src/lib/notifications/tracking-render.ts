// Pushes the tracking notifications. The foreground hook (useMissionNotification) and the
// headless task both call it with the same view, so they cannot say different things.
//
// Android: the SDK's notification carries the text at rest, ours only shows en route, without
// network or during a Sortie en solo (tracking-notification.ts). The iPhone keeps the notification
// it had (`updateMissionNotification`), unchanged.
//
// What this reads by itself, so that both callers get it: the network (NetInfo), and the running
// Sortie en solo from the copy the phone keeps (solo-outing-store.ts, written by useCurrentOuting).

import { Platform } from 'react-native'

import { readConnectivity } from '../connectivity'
import { applyServiceNotification } from '../location/service-notification'
import { parseOuting, planReminders } from '../solo-outing-schedule'
import { loadSoloOuting } from '../solo-outing-store'
import {
	MISSION_NOTIFICATION_CHANNEL_ID,
	cancelMissionNotification,
	notificationProvider,
	updateMissionNotification,
} from './index'
import { MISSION_NOTIFICATION_ID, type MissionNotificationView } from './mission-notification'
import { badgeResource } from './notification-badge'
import {
	type OwnTrackingNotification,
	type ServiceNotificationText,
	type TrackingBadge,
	buildTrackingNotifications,
	sameOwnNotification,
	sameServiceText,
} from './tracking-notification'

type Translate = (key: string, options?: Record<string, unknown>) => string

const BADGES: Record<TrackingBadge, string> = {
	destination: badgeResource('destination'),
	offline: 'notification_badge_offline', // generate-notification-assets.mjs
}

// When this JS context first saw the network gone. Kept in memory only: after a restart of the
// process the time is unknown and the text says « Sans réseau » without one, rather than guess.
let offlineSince: Date | null = null
// What was last pushed. `undefined`: nothing pushed by this context yet, so the first render
// always acts (it also removes the notification an earlier version showed at rest).
let lastService: ServiceNotificationText | undefined
let lastOwn: OwnTrackingNotification | null | undefined

export function trackOffline(online: boolean, now: Date): { since: Date | null } | null {
	if (online) {
		offlineSince = null
		return null
	}
	offlineSince ??= now
	return { since: offlineSince }
}

async function nextCheckInAt(operationId: string): Promise<Date | null> {
	const outing = await loadSoloOuting(operationId)
	return outing ? planReminders(parseOuting(outing)).reminderAt : null
}

async function pushOwn(own: OwnTrackingNotification | null): Promise<void> {
	if (own === null) {
		await notificationProvider.cancelNotification(MISSION_NOTIFICATION_ID)
		return
	}
	await notificationProvider.displayOngoingNotification({
		id: MISSION_NOTIFICATION_ID,
		title: own.title,
		body: own.body,
		channelId: MISSION_NOTIFICATION_CHANNEL_ID,
		progress: own.progressPercent !== null ? { max: 100, current: own.progressPercent } : undefined,
		largeIcon: own.badge ? BADGES[own.badge] : undefined,
		data: { target: own.target },
	})
}

export async function renderTrackingNotifications(
	view: MissionNotificationView,
	operationId: string,
	t: Translate,
	language: string,
	// The network as the caller last heard it (the hook's NetInfo listener); asked here otherwise.
	{ online = null, now = new Date() }: { online?: boolean | null; now?: Date } = {},
): Promise<void> {
	if (Platform.OS !== 'android') {
		await updateMissionNotification(view, t, language)
		return
	}
	const [isOnline, checkInAt] = await Promise.all([
		online ?? readConnectivity().then((state) => state.online),
		nextCheckInAt(operationId),
	])
	const { service, own } = buildTrackingNotifications(
		{ view, offline: trackOffline(isOnline, now), nextCheckInAt: checkInAt },
		t,
		language,
	)
	// No `service` text: the SDK stops (Pause, no Assignment) and its notification goes with it.
	if (service && (lastService === undefined || !sameServiceText(lastService, service))) {
		if (await applyServiceNotification(service)) lastService = service
	}
	if (lastOwn !== undefined && sameOwnNotification(lastOwn, own)) return
	lastOwn = own
	await pushOwn(own)
}

// Tracking stopped: our notification goes, and the next start pushes everything again.
export async function cancelTrackingNotifications(): Promise<void> {
	lastService = undefined
	lastOwn = undefined
	await cancelMissionNotification()
}
