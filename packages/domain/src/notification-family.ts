import type { AlertCause } from './alert'
import type { LogEntryEventCode } from './log-entry'
import { isUrgentMessage } from './notification-keys'

// Every Notification belongs to a family, which picks its Android
// channel, its sound and its badge. Read by the server (the push payload's `family`) and by the
// App Terrain (a payload without it, and the notifications the app posts itself).
export const NOTIFICATION_FAMILIES = [
	'sos',
	'urgent',
	'message',
	'destination',
	'information',
] as const
export type NotificationFamily = (typeof NOTIFICATION_FAMILIES)[number]
export type CriticalFamily = Extract<NotificationFamily, 'sos' | 'urgent'>

// The Journal codes a push goes out for: the server's recipient resolvers are keyed by this
// list, so a code cannot notify without a family below.
export const NOTIFIED_LOG_CODES = [
	'ASSIGNMENT_CHANGED',
	'POI_ASSIGNMENT_CREATED',
	'POI_ASSIGNMENT_UNASSIGNED',
	'POI_ASSIGNMENT_ARRIVED',
	'ASSET_STATUS_CHANGED',
	'ASSET_TEAM_CHANGED',
	'TOUR_UPDATED',
	'MESSAGE_SENT',
	'ALERT_RAISED',
	'ALERT_ACKNOWLEDGED',
	'ALERT_ESCALATED',
	'ALERT_CLOSED',
] as const satisfies readonly LogEntryEventCode[]
export type NotifiedLogCode = (typeof NOTIFIED_LOG_CODES)[number]

// « SOS levé », a push code of its own that no Journal entry carries.
export const NOTIFIED_CODES = [...NOTIFIED_LOG_CODES, 'SOS_LIFTED'] as const
export type NotifiedCode = (typeof NOTIFIED_CODES)[number]

export interface FamilySource {
	code: string
	level: string
	// Set by the server for an `ALERT_*` entry. Absent from a push payload (categorical).
	alertCause?: AlertCause
}

export function alertCauseFamily(cause: AlertCause): NotificationFamily {
	if (cause === 'sos') return 'sos'
	return cause === 'battery_low' ? 'information' : 'urgent'
}

// Without the cause, an opening still tells it by its level (alert-log-levels.ts: SOS 5, a
// doubt 4, a low battery 3). An escalation is always level 4 and never a low battery.
function alertFamily({ level, alertCause }: FamilySource): NotificationFamily {
	if (alertCause) return alertCauseFamily(alertCause)
	if (level === '5') return 'sos'
	return level === '3' ? 'information' : 'urgent'
}

const FAMILY_BY_CODE: Record<
	NotifiedCode,
	NotificationFamily | ((n: FamilySource) => NotificationFamily)
> = {
	ASSIGNMENT_CHANGED: 'information',
	POI_ASSIGNMENT_CREATED: 'destination',
	POI_ASSIGNMENT_UNASSIGNED: 'destination',
	POI_ASSIGNMENT_ARRIVED: 'destination',
	ASSET_STATUS_CHANGED: 'information',
	ASSET_TEAM_CHANGED: 'information',
	TOUR_UPDATED: 'information',
	MESSAGE_SENT: (n) => (isUrgentMessage(n) ? 'urgent' : 'message'),
	ALERT_RAISED: alertFamily,
	ALERT_ESCALATED: alertFamily,
	ALERT_ACKNOWLEDGED: 'information',
	ALERT_CLOSED: 'information',
	SOS_LIFTED: 'information',
}

export function notificationFamilyOf(source: FamilySource): NotificationFamily {
	const rule = FAMILY_BY_CODE[source.code as NotifiedCode]
	if (rule === undefined) return 'information'
	return typeof rule === 'function' ? rule(source) : rule
}

// The `critical` render mode (rings through silent mode) is theirs alone.
export function isCriticalFamily(family: NotificationFamily): family is CriticalFamily {
	return family === 'sos' || family === 'urgent'
}

export function parseNotificationFamily(value: unknown): NotificationFamily | null {
	return NOTIFICATION_FAMILIES.find((family) => family === value) ?? null
}
