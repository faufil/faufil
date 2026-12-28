// The ids a phone shows a notification under. The app's own poll and the push
// (its `collapseKey`) use the same id for the same event, so the second one to arrive does not
// ring again (and replaces the notification if it gets that far).

// One per Alerte, one more once it escalates (an Alerte escalates once). The escalation's key
// only keeps it from ringing twice: it is shown under the opening's (`alertDisplayKey`).
export function alertNotificationKey(alertId: string, escalated: boolean): string {
	return escalated ? `alert-${alertId}-escalated` : `alert-${alertId}`
}

// The id every notification of one Alerte is shown under: the taking in charge, the
// escalation and the end replace the opening instead of piling up under it.
export function alertDisplayKey(alertId: string): string {
	return alertNotificationKey(alertId, false)
}

export type AlertFollowUp = 'acknowledged' | 'closed'

export function alertFollowUpNotificationKey(alertId: string, followUp: AlertFollowUp): string {
	return `alert-${alertId}-${followUp}`
}

// The keys a taking in charge or an end settles: once either is known, an opening or an
// escalation that arrives late must not ring.
export function alertKeysSettledBy(alertId: string): string[] {
	return [alertNotificationKey(alertId, false), alertNotificationKey(alertId, true)]
}

// One trip notification per Moyen: a destination received, withdrawn or reached replaces
// the one before it. Each event keeps its own key (`collapseKey`) so it rings once.
export function tripNotificationKey(assetId: string): string {
	return `trip-${assetId}`
}

export function poiDispatchCollapseKey(poiAssignmentId: string): string {
	return `poi-dispatch:${poiAssignmentId}`
}

export function poiUnassignedCollapseKey(poiAssignmentId: string): string {
	return `poi-unassigned:${poiAssignmentId}`
}

export function messageNotificationKey(messageId: string): string {
	return `message-${messageId}`
}

// « SOS levé » on the phone of the person who sent it: one per Alerte, shared by the
// push and the app's own check, so the phone rings once whichever comes first.
export function sosLiftedNotificationKey(alertId: string): string {
	return `alert-${alertId}-lifted`
}

// An urgent Message is a `MESSAGE_SENT` bumped above its base level ('2' → '3',
// packages/shared log-levels.ts): its level, not its code, tells it from an ordinary one. Read by
// the push (render mode, iPhone text) and by the phone (its text), so they cannot disagree.
const URGENT_MESSAGE_LEVEL = '3'

export function isUrgentMessage(notification: { code: string; level: string }): boolean {
	return notification.code === 'MESSAGE_SENT' && notification.level >= URGENT_MESSAGE_LEVEL
}
