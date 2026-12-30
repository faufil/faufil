import { type NotificationFamily, isCriticalFamily } from './notification-family'

// The buttons of a phone notification. A category is a set of buttons: iOS shows them only through
// a category registered by the app and named by the push (`aps.category`), Android reads them from
// the notification itself. The server and the App Terrain pick the category with the same function.
const ACTIONS = ['acknowledge', 'map', 'reply', 'accept', 'route', 'arrived', 'open'] as const
export const NOTIFICATION_ACTIONS = ACTIONS
export type NotificationAction = (typeof NOTIFICATION_ACTIONS)[number]

export const NOTIFICATION_CATEGORIES = {
	alert: ['acknowledge', 'map'],
	message: ['reply'],
	destination: ['accept', 'route'],
	// The tracking notification while the Moyen is on its way to a destination.
	'en-route': ['arrived', 'route'],
	'operation-opened': ['open'],
} as const satisfies Record<string, readonly NotificationAction[]>
export type NotificationCategory = keyof typeof NOTIFICATION_CATEGORIES

// « Prendre en charge » and « Je suis arrivé » open the app, which asks for the unlock, so a press
// in a pocket does nothing; so do « Carte », « Itinéraire » and « Ouvrir ». « Accepter » and
// « Répondre » go out from the notification.
const OPENING_APP = ['acknowledge', 'map', 'route', 'arrived', 'open'] as const
export const IN_APP_ACTIONS: ReadonlySet<NotificationAction> = new Set(OPENING_APP)

export function isNotificationAction(value: unknown): value is NotificationAction {
	return NOTIFICATION_ACTIONS.some((action) => action === value)
}

// An Alerte still open (SOS, missed Check-in, lost signal, no movement), a Message, a destination
// received. A low battery, an Information and an Alerte taken in charge have no button.
export function notificationCategoryOf(source: {
	code: string
	family: NotificationFamily
}): NotificationCategory | null {
	switch (source.code) {
		case 'ALERT_RAISED':
		case 'ALERT_ESCALATED':
			return isCriticalFamily(source.family) ? 'alert' : null
		case 'MESSAGE_SENT':
			return 'message'
		case 'POI_ASSIGNMENT_CREATED':
			return 'destination'
		case 'OPERATION_OPENED':
			return 'operation-opened'
		default:
			return null
	}
}
