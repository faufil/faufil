// The life of an Alerte's notification on a Responsable's
// phone. The opening rings; an SOS rings once more after 2 minutes if nobody took it in charge;
// the taking in charge or the end replaces it in silence and stops both rings.
import {
	type AlertFollowUp,
	alertDisplayKey,
	alertFollowUpNotificationKey,
	alertKeysSettledBy,
} from '@faufil/domain'

import { familyChannelId, notificationProvider } from '.'
import { badgeFor } from './notification-badge'
import { notificationKeySeenBefore } from './shown-notification-keys'
import type { NotificationData } from './types'

export const SOS_REMINDER_DELAY_MS = 2 * 60 * 1000

// Scheduled on the phone under the SOS's own id, so it rings with the app closed and without
// network, and replaces the SOS rather than adding one. iPhone app closed: nothing runs to
// schedule it (documented).
export async function scheduleSosReminder(
	sos: { alertId: string; title: string; body: string; data: NotificationData },
	nowMs: number = Date.now(),
): Promise<void> {
	await notificationProvider.scheduleNotification({
		id: alertDisplayKey(sos.alertId),
		title: sos.title,
		body: sos.body,
		data: { ...sos.data, family: 'sos' },
		channelId: familyChannelId('sos'),
		family: 'sos',
		atMs: nowMs + SOS_REMINDER_DELAY_MS,
		largeIcon: await badgeFor('sos'),
	})
}

// A taking in charge or an end, whichever door brought it: the opening and the escalation can
// no longer ring (a late push of either is dropped), and the ringing one and its reminder go.
export async function settleAlertNotification(alertId: string): Promise<void> {
	for (const key of alertKeysSettledBy(alertId)) notificationKeySeenBefore(key)
	await notificationProvider.cancelNotification(alertDisplayKey(alertId))
}

// « Prendre en charge » or « Lever » on this phone: a gesture, so no notification of it here
// (the push is not sent to its author, the poll finds its key taken), and the ringing stops.
export async function settleOwnAlertGesture(
	alertId: string,
	followUp: AlertFollowUp,
): Promise<void> {
	notificationKeySeenBefore(alertFollowUpNotificationKey(alertId, followUp))
	await settleAlertNotification(alertId)
}
