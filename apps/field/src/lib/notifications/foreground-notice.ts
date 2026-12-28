import { MISSION_NOTIFICATION_ID } from './mission-notification'
import type { NotificationData } from './types'

// With the app open on iPhone, the system banner covered the SOS button for a few
// seconds. A notification the app shows itself (`displayNotification`) now asks iOS for its
// sound, its badge and its place in the notification centre, but not for the banner: the app
// draws its own message under the top row instead (ForegroundNoticeBanner). In the background
// iOS never reads these options, so nothing changes there.
export const IN_APP_FOREGROUND_PRESENTATION = {
	alert: false,
	banner: false,
	list: true,
	sound: true,
	badge: true,
} as const

export interface ForegroundNotice {
	// New for every delivery, so the message's countdown starts again when the next one
	// replaces it (the latest one is the one on screen).
	key: string
	title: string
	body: string
	data?: NotificationData
}

// The parts of notify-kit's delivered notification this reads.
export interface DeliveredNotification {
	id?: string
	title?: string
	body?: string
	data?: NotificationData
	ios?: {
		interruptionLevel?: string
		foregroundPresentationOptions?: { banner?: boolean }
	}
}

let deliveries = 0

// iOS presented the notification in the foreground without a banner: the app owes one.
// The ongoing tracking notification also goes without a banner, but it must stay silent on
// screen as well. An Information is `passive` too and still gets its message.
// A scheduled notification keeps the system banner.
export function toForegroundNotice(
	notification: DeliveredNotification | undefined,
): ForegroundNotice | null {
	if (!notification) return null
	if (notification.ios?.foregroundPresentationOptions?.banner !== false) return null
	if (notification.id === MISSION_NOTIFICATION_ID) return null
	const title = notification.title ?? ''
	const body = notification.body ?? ''
	if (title === '' && body === '') return null
	deliveries += 1
	return {
		key: `${notification.id ?? 'notice'}-${deliveries}`,
		title,
		body,
		data: notification.data,
	}
}
