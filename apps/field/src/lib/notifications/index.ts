import { NEXT_POINT_SOUND_FILE, type NotificationFamily, isCriticalFamily } from '@faufil/domain'

import { Platform } from 'react-native'

import { resolveAssetStatusLabel } from '../asset-status-label'
import { formatClockTime } from '../format-clock-time'
import { formatDistanceMeters } from '../geo'
import { CRITICAL_FAMILY_CHANNELS, type CriticalFamily } from './critical-family-channel'
import { iosBadgeAttachment } from './ios-badge-attachment'
import type { MissionNotificationPayload, MissionNotificationView } from './mission-notification'
import { MISSION_NOTIFICATION_ID, shouldRedisplayMissionNotification } from './mission-notification'
import { type BadgeHint, badgeFor } from './notification-badge'
import type { NotificationButton } from './notification-buttons'
import { NOTIFICATION_EXPIRY_MS, expiresOnItsOwn } from './notification-expiry'
import { notifyKitProvider } from './notify-kit-provider'
import type {
	CriticalAlertState,
	NotificationChannel,
	NotificationData,
	NotificationPermissionStatus,
	NotificationProvider,
} from './types'

// Minimal translate shape — the foreground hook's `t` and the headless task's standalone
// i18n both fit, with the interpolation bag for localized values (the fr/en "%" spacing).
type Translate = (key: string, options?: Record<string, unknown>) => string

// Single concrete provider today; the interface is what's swappable.
export const notificationProvider: NotificationProvider = notifyKitProvider

export type {
	CriticalAlertState,
	NotificationData,
	NotificationPermissionStatus,
	NotificationProvider,
} from './types'

export async function requestNotificationPermission(): Promise<void> {
	await notificationProvider.requestPermission()
}

// The disclosure sequence's own read of "is there even anything left to ask
// for", never itself the trigger for an OS dialog (that stays `requestNotificationPermission`
// above, called once from the single sequencing point).
export async function getNotificationPermissionStatus(): Promise<NotificationPermissionStatus> {
	return notificationProvider.getPermissionStatus()
}

// One Android channel per family, so the person can switch one off without
// the others. Android freezes a channel's sound at its creation: new ids, each replacing the
// channel its events used to ring on. SOS and Urgent live in critical-family-channel.ts.
const FAMILY_CHANNELS: Record<
	Exclude<NotificationFamily, CriticalFamily>,
	Omit<NotificationChannel, 'name'>
> = {
	message: {
		id: 'family-message',
		sound: 'faufil_message',
		vibrationPattern: [1, 300],
		replaces: ['messages-v2', 'messages'],
	},
	destination: {
		id: 'family-destination',
		sound: 'faufil_destination',
		vibrationPattern: [1, 200, 150, 200],
		replaces: ['poi-arrival-v2', 'poi-arrival'],
	},
	// No sound: shown in the shade, without sound or vibration.
	information: { id: 'family-information', importance: 'low', replaces: ['alerts-v2', 'alerts'] },
}

// The passage to the next point of a Tournée: a Destination with a short low
// note of its own, on a channel the person can cut alone. Android attaches the sound to the channel.
const NEXT_POINT_CHANNEL: Omit<NotificationChannel, 'name'> = {
	id: 'family-next-point',
	sound: 'faufil_next_point',
	vibrationPattern: [1, 120],
}

// The id to post on. SOS and Urgent: the plain one, used when the repair at display fails.
export function familyChannelId(family: NotificationFamily): string {
	return isCriticalFamily(family)
		? CRITICAL_FAMILY_CHANNELS[family].plain
		: FAMILY_CHANNELS[family].id
}

const channelName = (t: Translate, family: NotificationFamily) =>
	t(`field.notifications.channels.${family}`)

// Every family's channel, named in the person's language. Idempotent, called on each mount.
export async function ensureFamilyNotificationChannels(t: Translate): Promise<void> {
	for (const [family, channel] of Object.entries(FAMILY_CHANNELS)) {
		await notificationProvider.ensureChannel({
			...channel,
			name: channelName(t, family as NotificationFamily),
		})
	}
	await notificationProvider.ensureChannel({
		...NEXT_POINT_CHANNEL,
		name: t('field.notifications.channels.nextPoint'),
	})
	await notificationProvider.registerCategories(t)
	await notificationProvider.ensureCriticalChannels({
		sos: channelName(t, 'sos'),
		urgent: channelName(t, 'urgent'),
	})
}

// Asks for the iOS Critical Alerts authorization on top of the ordinary one. Only
// worth calling once the build carries Apple's entitlement; without it iOS answers "denied".
export async function requestCriticalAlertPermission(): Promise<void> {
	await notificationProvider.requestPermission({ criticalAlert: true })
}

export async function getCriticalAlertState(): Promise<CriticalAlertState> {
	return notificationProvider.getCriticalAlertState()
}

export interface FamilyNotification {
	// A stable id replaces an earlier notification for the same event.
	id?: string
	family: NotificationFamily
	title: string
	body: string
	// `data.target`: the tab a tap opens (useNotificationNavigation.ts).
	data: NotificationData
	badge?: BadgeHint
	// The push code it stands for, read by the expiry (notification-expiry.ts).
	code?: string
	// A destination given on leaving the previous point: its own sound.
	nextPoint?: boolean
	// The late text of a notification already shown: replaces it without ringing.
	silentUpdate?: boolean
	// The buttons (Android) and the category that shows them (iPhone). None on an Information.
	buttons?: readonly NotificationButton[]
	category?: string
}

// A notification on its family's channel, with its badge. SOS and Urgent ring through
// silent mode (and as a Critical Alert on iOS); the OS still decides, per the person's grant.
// On iPhone, without that grant, they pass the Focus (time-sensitive).
export async function displayFamilyNotification(notification: FamilyNotification): Promise<void> {
	const { family, code, nextPoint } = notification
	// `family` and `code` ride in `data`, where the iPhone's clear-on-open reads them back.
	const data = { ...notification.data, family, ...(code ? { code } : {}) }
	await notificationProvider.displayNotification({
		id: notification.id,
		title: notification.title,
		body: notification.body,
		data,
		channelId: nextPoint ? NEXT_POINT_CHANNEL.id : familyChannelId(family),
		family,
		largeIcon: await badgeFor(family, notification.badge),
		iosAttachment: await iosBadgeAttachment(family, notification.badge),
		...(expiresOnItsOwn(data) ? { timeoutAfterMs: NOTIFICATION_EXPIRY_MS } : {}),
		...(nextPoint ? { iosSound: NEXT_POINT_SOUND_FILE } : {}),
		silentUpdate: notification.silentUpdate,
		buttons: notification.buttons,
		category: notification.buttons?.length ? notification.category : undefined,
	})
}

// The persistent status/mission notification: its own silent LOW-importance channel
// (it updates on every heartbeat), and a fixed `id` so each update replaces the last one.
export const MISSION_NOTIFICATION_CHANNEL_ID = 'mission'

// The last payload actually pushed to the OS, or null when nothing is on
// screen. See the comparison in `updateMissionNotification` below.
let lastDisplayedPayload: MissionNotificationPayload | null = null

export async function ensureMissionNotificationChannel(t: Translate): Promise<void> {
	await notificationProvider.ensureChannel({
		id: MISSION_NOTIFICATION_CHANNEL_ID,
		name: t('field.notifications.mission.channelName'),
		importance: 'low',
	})
}

// Renders a `MissionNotificationView` (the pure decision, see mission-notification.ts)
// into the ongoing notification: resolves the status label, formats the distance in
// `language`, and — in mission mode — folds status + distance + percent into the
// body beneath the POI-name title, with a native progress bar. (notify-kit 10.5 has no
// `subText` slot, so the status rides in the body.)
export async function updateMissionNotification(
	view: MissionNotificationView,
	t: Translate,
	language: string,
	// On the way, the buttons of the trip and the Operation they act in.
	extra: {
		buttons?: readonly NotificationButton[]
		category?: string
		data?: NotificationData
	} = {},
): Promise<void> {
	// No active Assignment — nothing to show. The single place this teardown
	// decision lives (both call sites just render whatever the pure builder
	// returned), so it can't drift between the foreground and headless paths.
	if (view.variant === 'none') {
		await cancelMissionNotification()
		return
	}

	const statusLabel = view.status ? resolveAssetStatusLabel(t, view.status) : null
	const trackingActive = t('field.notifications.mission.trackingActive')

	// The notification's identity line: which Operation this device is
	// transmitting on. Falls back to the old title when the name is unknown (an
	// Operation read that failed, or a context persisted before this shipped) rather
	// than rendering a bare "Faufil ·".
	const title = view.operationName
		? t('field.notifications.mission.identity', { operation: view.operationName })
		: trackingActive

	// An *absolute* time, deliberately: it stays true without any re-push,
	// unlike an app-rendered "il y a X min" which would need one to stay honest. The
	// Android chronometer keeps running alongside it at no cost.
	// No "not transmitting" branch any more: a Pause now
	// tears the notification down upstream (`buildMissionNotification`'s own `isPaused`
	// guard, checked before this renderer ever sees the view), so every render this
	// function still gets to build is a genuinely transmitting one.
	const lastSentMs = view.lastReportedAtMs
	const lastSentAt = lastSentMs !== null ? formatClockTime(new Date(lastSentMs), language) : null
	const transmissionLine =
		lastSentAt !== null
			? t('field.notifications.mission.transmittedAt', { time: lastSentAt })
			: null

	let payload: MissionNotificationPayload
	if (view.variant === 'status-only') {
		payload = {
			title,
			// The status moves into the body now that the title carries the Operation.
			body: [statusLabel ?? trackingActive, transmissionLine].filter(Boolean).join(' · '),
			progressPercent: null,
			lastReportedAtMs: view.lastReportedAtMs,
			target: view.target,
		}
	} else {
		const distanceLabel =
			view.distanceMeters !== null ? formatDistanceMeters(view.distanceMeters, language) : null
		const percentLabel =
			view.progressPercent !== null
				? t('field.notifications.mission.progressPercent', { percent: view.progressPercent })
				: null
		payload = {
			title,
			// Nothing is lost from the mission line: the POI leads the body, then
			// status, distance and percent exactly as before, with transmission last.
			body: [view.poiName, statusLabel, distanceLabel, percentLabel, transmissionLine]
				.filter(Boolean)
				.join(' · '),
			progressPercent: view.progressPercent,
			lastReportedAtMs: view.lastReportedAtMs,
			target: view.target,
		}
	}

	// The payload is built first, then compared: it is already through i18n
	// and distance formatting, so this is a comparison of what the user would
	// actually see, not of the raw inputs. Skipping an identical render is what stops
	// iOS re-alerting on every GPS fix (see shouldRedisplayMissionNotification).
	// Deliberately module state rather than a parameter: both call sites — the
	// foreground hook and the headless task — get the gate for free and cannot
	// forget it. They run in separate JS contexts, so each dedupes its own repeats.
	if (
		!shouldRedisplayMissionNotification(lastDisplayedPayload, payload, {
			rendersChronometer: Platform.OS === 'android',
		})
	) {
		return
	}
	lastDisplayedPayload = payload

	await notificationProvider.displayOngoingNotification({
		id: MISSION_NOTIFICATION_ID,
		title: payload.title,
		body: payload.body,
		channelId: MISSION_NOTIFICATION_CHANNEL_ID,
		progress:
			payload.progressPercent !== null ? { max: 100, current: payload.progressPercent } : undefined,
		timestampMs: payload.lastReportedAtMs ?? undefined,
		data: { ...extra.data, target: payload.target },
		buttons: extra.buttons,
		category: extra.category,
	})
}

export async function cancelMissionNotification(): Promise<boolean> {
	// Forget what was on screen, so the notification is rebuilt from scratch the
	// next time tracking starts rather than being skipped as "already displayed".
	lastDisplayedPayload = null
	return notificationProvider.cancelNotification(MISSION_NOTIFICATION_ID)
}
