// Pushes the tracking notifications, for the foreground hook and the headless task alike. Android:
// the SDK's notification carries the text at rest, ours shows en route, without network or during a
// Sortie en solo (tracking-notification.ts). The iPhone keeps the one it had.

import { Platform } from 'react-native'

import { readConnectivity } from '../connectivity'
import { logDiagnosticEvent } from '../diagnostic-log'
import { applyServiceNotification } from '../location/service-notification'
import { parseOuting, planReminders } from '../solo-outing-schedule'
import { loadSoloOuting } from '../solo-outing-store'
import {
	MISSION_NOTIFICATION_CHANNEL_ID,
	cancelMissionNotification,
	notificationProvider,
	updateMissionNotification,
} from './index'
import { latestWins } from './latest-wins'
import { MISSION_NOTIFICATION_ID, type MissionNotificationView } from './mission-notification'
import { badgeResource } from './notification-badge'
import { type NotificationButton, buttonsOf } from './notification-buttons'
import { doubtOffline, resetOfflineWatch, watchOffline } from './offline-watch'
import {
	type OwnTrackingNotification as Own,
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

// `undefined`: nothing pushed by this context yet, so the first render acts (and removes ours an
// earlier version showed at rest). Ours: one call at a time, the last state asked wins.
let lastService: ServiceNotificationText | undefined
const own = latestWins<Own | null>(sameOwnNotification)
let offlineShown = false
// The last render, done again once the 15 seconds before « Sans réseau » are over.
let renderAgain: (() => void) | null = null

async function nextCheckInAt(operationId: string): Promise<Date | null> {
	const outing = await loadSoloOuting(operationId)
	return outing ? planReminders(parseOuting(outing)).reminderAt : null
}

// On the way: « Je suis arrivé » and « Itinéraire », with the Operation so a press lands there.
interface EnRouteExtra {
	buttons?: NotificationButton[]
	category?: string
	data: Record<string, string>
}

function enRouteButtons(enRoute: boolean, operationId: string, t: Translate): EnRouteExtra {
	if (!enRoute) return { data: {} }
	return { buttons: buttonsOf('en-route', t), category: 'en-route', data: { operationId } }
}

function pushOwn(next: Own | null, operationId: string, t: Translate): Promise<boolean> {
	if (next === null) return notificationProvider.cancelNotification(MISSION_NOTIFICATION_ID)
	const buttons = enRouteButtons(next.kind === 'route', operationId, t)
	return notificationProvider.displayOngoingNotification({
		id: MISSION_NOTIFICATION_ID,
		title: next.title,
		body: next.body,
		channelId: MISSION_NOTIFICATION_CHANNEL_ID,
		progress:
			next.progressPercent !== null ? { max: 100, current: next.progressPercent } : undefined,
		largeIcon: next.badge ? BADGES[next.badge] : undefined,
		...buttons,
		data: { ...buttons.data, target: next.target },
	})
}

// The diagnostic log gets each time « Sans réseau » shows or goes, and each failed try.
function logOffline(next: Own | null, done: boolean): boolean {
	const offline = next?.badge === 'offline'
	if (offline === offlineShown) return done
	if (done) offlineShown = offline
	const what = `[notifications] offline notice ${offline ? 'shown' : 'removed'}`
	logDiagnosticEvent(done ? 'info' : 'warn', done ? what : `${what}: failed, retried next render`)
	return done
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
		const enRoute = view.variant === 'mission' && !view.arrivedLocally
		return updateMissionNotification(view, t, language, enRouteButtons(enRoute, operationId, t))
	}
	renderAgain = () => void renderTrackingNotifications(view, operationId, t, language, { online })
	const [isOnline, checkInAt] = await Promise.all([
		online ?? readConnectivity().then((state) => state.online),
		nextCheckInAt(operationId),
	])
	const offline = await watchOffline(
		{ online: isOnline, now, lastReportedAtMs: view.lastReportedAtMs },
		{
			refresh: () => readConnectivity({ refresh: true }).then((state) => state.online),
			recheck: () => renderAgain?.(),
		},
	)
	const { service, own: next } = buildTrackingNotifications(
		{ view, offline, nextCheckInAt: checkInAt },
		t,
		language,
	)
	// No `service` text: the SDK stops (Pause, no Assignment) and its notification goes with it.
	if (service && (lastService === undefined || !sameServiceText(lastService, service))) {
		if (await applyServiceNotification(service)) lastService = service
	}
	await own.request(next, async (value) => logOffline(value, await pushOwn(value, operationId, t)))
}

// Back in the foreground: what is on screen is not trusted any more, and Android is asked for
// the network again before « Sans réseau » shows. The caller renders right after.
export function distrustTrackingNotifications(): void {
	own.forget()
	doubtOffline()
}

// Tracking stopped: our notification goes, and the next start pushes everything again.
export async function cancelTrackingNotifications(): Promise<void> {
	lastService = undefined
	renderAgain = null
	resetOfflineWatch()
	const cancel = async () => logOffline(null, await cancelMissionNotification())
	await own.request(null, cancel, { force: true })
	own.forget()
}
