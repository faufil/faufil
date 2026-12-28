import { alerts, and, db, desc, eq, sql } from '@faufil/db'

import type { DispatchLogEntry } from './push/resolve-recipients'

// The Alerte a Journal entry stands for: the entry targets the Moyen, so the latest Alerte of
// that Moyen (by opening, or by escalation for an escalation) is the one. Read by the e-mail
// (its cause) and by the push (its notification key).
export async function alertOfEntry(entry: DispatchLogEntry) {
	if (entry.targetType !== 'asset' || !entry.targetId) return null
	const order =
		entry.code === 'ALERT_ESCALATED'
			? sql`${alerts.escalatedAt} DESC NULLS LAST`
			: desc(alerts.openedAt)
	const [row] = await db
		.select({ id: alerts.id, cause: alerts.cause })
		.from(alerts)
		.where(and(eq(alerts.operationId, entry.operationId), eq(alerts.assetId, entry.targetId)))
		.orderBy(order)
		.limit(1)
	return row ?? null
}
