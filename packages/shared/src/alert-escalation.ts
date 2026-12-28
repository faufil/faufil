// An Alerte nobody took charge of within 10 minutes is escalated once: the
// whole Operation staff (every Admin and Éditeur, plus the Responsables) is notified.
// `battery_low` is information, never escalated. Run by the API's watch loop once a minute.
import { alerts, and, db, eq, isNull, lte, ne } from '@faufil/db'

import { CAUSE_LABELS, assetName, displayName, logAlertEvent } from './alert-journal'
import { emitAlertChanged } from './realtime-events'

export const ALERT_ESCALATION_DELAY_MS = 10 * 60_000

// Returns the number of Alertes escalated by this pass. The conditional UPDATE is the
// guard: an Alerte acknowledged, closed or already escalated between the read and the
// write is left alone, so two passes (or two API instances) can't escalate it twice.
export async function escalateDueAlerts(now: Date): Promise<number> {
	const cutoff = new Date(now.getTime() - ALERT_ESCALATION_DELAY_MS)
	const due = await db
		.select({ id: alerts.id })
		.from(alerts)
		.where(
			and(
				eq(alerts.state, 'open'),
				ne(alerts.cause, 'battery_low'),
				isNull(alerts.escalatedAt),
				lte(alerts.openedAt, cutoff),
			),
		)

	let escalated = 0
	for (const { id } of due) {
		const [row] = await db
			.update(alerts)
			.set({ escalatedAt: now })
			.where(and(eq(alerts.id, id), eq(alerts.state, 'open'), isNull(alerts.escalatedAt)))
			.returning()
		if (!row) continue
		escalated += 1
		await logAlertEvent(
			row,
			row.userId,
			'ALERT_ESCALATED',
			`${CAUSE_LABELS[row.cause]} (${await assetName(row.assetId)}) sans prise en charge depuis 10 minutes, concernant ${await displayName(row.userId)}.`,
		)
		emitAlertChanged(row)
	}
	return escalated
}
