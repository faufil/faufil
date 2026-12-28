import { alerts, and, db, desc, eq, lte, sql } from '@faufil/db'
import type { Alert } from '@faufil/domain'

// An Alerte entry targets the Moyen, so the Alerte it speaks of is that
// Moyen's latest one opened by the time of the entry: an older Alerte's push opens that Alerte,
// not the Moyen's newest. (An entry always follows its Alerte; without one, the active first.)
export async function alertAsOfEntry(entry: {
	operationId: string
	targetId: string | null
	createdAt: Date
}): Promise<Alert | null> {
	if (!entry.targetId) return null
	const forMoyen = and(
		eq(alerts.operationId, entry.operationId),
		eq(alerts.assetId, entry.targetId),
	)
	const [asOfEntry] = await db
		.select()
		.from(alerts)
		.where(and(forMoyen, lte(alerts.openedAt, entry.createdAt)))
		.orderBy(desc(alerts.openedAt))
		.limit(1)
	if (asOfEntry) return asOfEntry
	const [row] = await db
		.select()
		.from(alerts)
		.where(forMoyen)
		.orderBy(sql`(${alerts.state} = 'closed')`, desc(alerts.openedAt))
		.limit(1)
	return row ?? null
}
