// What the Responsable's 15-second poll of the Alertes shows, without
// waiting for the push: the opening or the escalation, rung under the Alerte's one id, then its
// taking in charge or end, in silence. The opening says what the push says, read from the
// poll (the person, the Moyen, a distance, never a position).
import {
	alertCauseFamily,
	alertDisplayKey,
	alertFollowUpNotificationKey,
	isCriticalFamily,
} from '@faufil/domain'

import { displayFamilyNotification } from '.'
import type { NotifiableAlert } from '../responder-alert-notifications'
import { scheduleSosReminder, settleAlertNotification } from './alert-follow-up'
import { buttonsOf } from './notification-buttons'
import { notificationText } from './notification-text'
import {
	type PolledAlertContext,
	type PolledAlertFields,
	polledAlertContent,
} from './polled-alert-content'
import { pushNotificationContent } from './push-payload'
import { notificationKeySeenBefore } from './shown-notification-keys'

type Translate = (key: string, options?: Record<string, unknown>) => string
type PolledAlert = NotifiableAlert & { operationId: string }

export function ringForPolledAlert(
	alert: PolledAlert & PolledAlertFields,
	t: Translate,
	context: PolledAlertContext,
): void {
	const family = alertCauseFamily(alert.cause)
	const notification = {
		family,
		badge: { clock: true },
		// « Prendre en charge » and « Carte », as on the push, a low battery aside.
		data: { target: 'Alerts', operationId: alert.operationId, alertId: alert.id },
		...(isCriticalFamily(family) ? { category: 'alert', buttons: buttonsOf('alert', t) } : {}),
		...notificationText(polledAlertContent(alert, context), t, context.language),
	}
	void displayFamilyNotification({ ...notification, id: alertDisplayKey(alert.id) })
	if (family === 'sos' && !alert.escalatedAt) {
		void scheduleSosReminder({ alertId: alert.id, ...notification })
	}
}

// An Alerte this phone rang for, now taken in charge or closed: it stops ringing and says what
// happened, unless the push or this phone's own gesture already did.
export async function showPolledAlertFollowUp(alert: PolledAlert, t: Translate): Promise<void> {
	const followUp = alert.state === 'closed' ? 'closed' : 'acknowledged'
	await settleAlertNotification(alert.id)
	if (notificationKeySeenBefore(alertFollowUpNotificationKey(alert.id, followUp))) return
	const content = pushNotificationContent(
		{
			code: followUp === 'closed' ? 'ALERT_CLOSED' : 'ALERT_ACKNOWLEDGED',
			level: '3',
			alertCause: alert.cause,
			family: 'information',
			target: 'Alerts',
			renderMode: 'alert',
			operationId: alert.operationId,
			logEntryId: '',
		},
		t,
	)
	await displayFamilyNotification({ ...content, id: alertDisplayKey(alert.id) })
}
