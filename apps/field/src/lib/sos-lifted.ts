import { sosLiftedNotificationKey } from '@faufil/domain'

// The part of an `alert.changed` Alerte this rule reads.
export interface LiftedAlertView {
	id: string
	cause: string
	state: string
	userId: string | null
	closedBy: string | null
}

// The key of the « SOS levé » notice when someone else closed the caller's own SOS,
// null otherwise. The push carries the same key, so the phone shows it once.
export function sosLiftedKeyFor(alert: LiftedAlertView, userId: string | undefined): string | null {
	if (!userId || alert.cause !== 'sos' || alert.state !== 'closed') return null
	if (alert.userId !== userId || alert.closedBy === null || alert.closedBy === userId) return null
	return sosLiftedNotificationKey(alert.id)
}
