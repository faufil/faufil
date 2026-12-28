// The person whose SOS the coordination lifted is told so on their phone. They are not
// among the Responsables an `ALERT_CLOSED` reaches, and their text is not the Responsables'
// one, hence a payload of their own (`PersonalNotice`, personal-notice.ts).
import { alerts, db, eq } from '@faufil/db'
import { sosLiftedNotificationKey } from '@faufil/domain'

import type { PersonalNotice } from './personal-notice'
import type { DispatchLogEntry } from './resolve-recipients'

// The payload `code` of this notice. Not a Journal code: the entry stays `ALERT_CLOSED`, this
// only names the text the phone shows (`push.sosLifted`).
export const SOS_LIFTED_CODE = 'SOS_LIFTED'

// The Alerte the entry closed, read by the id `logAlertEvent` puts on the push bus.
async function closedAlertOf(entry: DispatchLogEntry) {
	if (!entry.alertId) return null
	const [row] = await db
		.select({ id: alerts.id, cause: alerts.cause, userId: alerts.userId })
		.from(alerts)
		.where(eq(alerts.id, entry.alertId))
	return row ?? null
}

// Only a SOS, and nothing when the person closed it themselves: they know. That covers a
// closure by the server, which `closeAlertsByServer` writes in the person's name.
export async function sosLiftedNoticeOf(entry: DispatchLogEntry): Promise<PersonalNotice | null> {
	if (entry.code !== 'ALERT_CLOSED') return null
	const sos = await closedAlertOf(entry)
	if (sos?.cause !== 'sos' || !sos.userId || sos.userId === entry.authorId) return null
	return {
		userId: sos.userId,
		code: SOS_LIFTED_CODE,
		target: 'Me',
		collapseKey: sosLiftedNotificationKey(sos.id),
	}
}
