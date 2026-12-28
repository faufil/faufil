// The keys a push carries. `collapseKey` is the event's own key, shared
// with the app's detection and polls, so the phone rings once per event whichever door it came
// through. `displayKey` is the notification it is shown under: every event of one Alerte, and
// every destination, withdrawal and arrival of one Moyen, replace the notification before them.
import { db, eq, poiAssignments } from '@faufil/db'
import {
	type AlertCause,
	alertDisplayKey,
	alertFollowUpNotificationKey,
	alertNotificationKey,
	messageNotificationKey,
	poiArrivalCollapseKey,
	poiDispatchCollapseKey,
	poiUnassignedCollapseKey,
	tripNotificationKey,
} from '@faufil/domain'

import { alertOfEntry } from '../alert-of-entry'
import type { DispatchLogEntry } from './resolve-recipients'
import type { NotificationPayload } from './transport'

export type NotificationKeys = Pick<
	NotificationPayload,
	'collapseKey' | 'displayKey' | 'alertId' | 'alertCause' | 'dispatchId'
>

// The keys readable from the Journal entry itself: an arrival, a Message.
export function collapseKeyFor(entry: DispatchLogEntry): string | undefined {
	if (entry.code === 'POI_ASSIGNMENT_ARRIVED' && entry.targetId) {
		return poiArrivalCollapseKey(entry.targetId)
	}
	if (entry.code === 'MESSAGE_SENT' && entry.targetType === 'message' && entry.targetId) {
		return messageNotificationKey(entry.targetId)
	}
	return undefined
}

function alertEventKey(code: string, alertId: string): string | undefined {
	if (code === 'ALERT_RAISED') return alertNotificationKey(alertId, false)
	if (code === 'ALERT_ESCALATED') return alertNotificationKey(alertId, true)
	if (code === 'ALERT_ACKNOWLEDGED') return alertFollowUpNotificationKey(alertId, 'acknowledged')
	if (code === 'ALERT_CLOSED') return alertFollowUpNotificationKey(alertId, 'closed')
	return undefined
}

// The entry targets the Moyen: the writer names the Alerte, else its latest one is read.
async function alertKeys(entry: DispatchLogEntry): Promise<NotificationKeys> {
	let alert: { id: string; cause: AlertCause } | null = null
	if (entry.alertId && entry.alertCause) alert = { id: entry.alertId, cause: entry.alertCause }
	else alert = await alertOfEntry(entry)
	if (!alert) return {}
	return {
		collapseKey: alertEventKey(entry.code, alert.id),
		displayKey: alertDisplayKey(alert.id),
		alertId: alert.id,
		alertCause: alert.cause,
	}
}

const POI_EVENT_KEY: Record<string, (poiAssignmentId: string) => string> = {
	POI_ASSIGNMENT_CREATED: poiDispatchCollapseKey,
	POI_ASSIGNMENT_UNASSIGNED: poiUnassignedCollapseKey,
	POI_ASSIGNMENT_ARRIVED: poiArrivalCollapseKey,
}

async function tripKeys(entry: DispatchLogEntry): Promise<NotificationKeys> {
	const eventKey = POI_EVENT_KEY[entry.code]
	if (!eventKey || entry.targetType !== 'poiAssignment' || !entry.targetId) return {}
	const [row] = await db
		.select({ assetId: poiAssignments.assetId })
		.from(poiAssignments)
		.where(eq(poiAssignments.id, entry.targetId))
	return {
		collapseKey: eventKey(entry.targetId),
		dispatchId: entry.targetId,
		...(row ? { displayKey: tripNotificationKey(row.assetId) } : {}),
	}
}

// The keys that need a database read, for an Alerte or a destination.
export async function notificationKeysOf(entry: DispatchLogEntry): Promise<NotificationKeys> {
	if (entry.code.startsWith('ALERT_')) return alertKeys(entry)
	return tripKeys(entry)
}
