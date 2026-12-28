import type { AlertCause } from './alert'
import { isUrgentMessage } from './notification-keys'

// The text a push is shown with, as a stem: `push.<stem>.title` and
// `.body`, in the App Terrain's i18n and in the iPhone's Localizable.strings (read by iOS
// itself when the app is closed). One rule for the server's loc-keys and the phone's own text.
export interface NotificationTextSource {
	code: string
	level: string
	alertCause?: AlertCause
	// A destination the server gave on leaving the previous point.
	autoAdvance?: boolean
}

const STEM_BY_CODE: Record<string, string> = {
	ASSIGNMENT_CHANGED: 'assignment',
	POI_ASSIGNMENT_CREATED: 'dispatch',
	POI_ASSIGNMENT_UNASSIGNED: 'unassigned',
	// Its own text: "you have arrived" is not "a new destination".
	POI_ASSIGNMENT_ARRIVED: 'arrival',
	ASSET_STATUS_CHANGED: 'status',
	ASSET_TEAM_CHANGED: 'team',
	TOUR_UPDATED: 'tour',
	ALERT_RAISED: 'alert',
	ALERT_ESCALATED: 'alert',
	MESSAGE_SENT: 'message',
	SOS_LIFTED: 'sosLifted',
}

// The end of an Alerte says « SOS » for an SOS, « Alerte » for any other cause.
function alertFollowUpStem(code: string, alertCause: AlertCause | undefined): string | undefined {
	const subject = alertCause === 'sos' ? 'sos' : 'alert'
	if (code === 'ALERT_ACKNOWLEDGED') return `${subject}Acknowledged`
	if (code === 'ALERT_CLOSED') return `${subject}Closed`
	return undefined
}

export function notificationTextStem(source: NotificationTextSource): string {
	if (isUrgentMessage(source)) return 'urgentMessage'
	if (source.code === 'POI_ASSIGNMENT_CREATED' && source.autoAdvance) return 'nextPoint'
	return alertFollowUpStem(source.code, source.alertCause) ?? STEM_BY_CODE[source.code] ?? 'generic'
}
