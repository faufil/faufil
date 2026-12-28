import { db, eq, instanceAuditLog } from '@faufil/db'

type AuditRow = typeof instanceAuditLog.$inferSelect

// Audit rows are written after the response is sent: poll until `count` rows of `action` exist.
export async function waitForAuditEntries(
	actorUserId: string,
	action: string,
	count: number,
	timeoutMs = 5000,
): Promise<AuditRow[]> {
	const start = Date.now()
	for (;;) {
		const rows = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, actorUserId))
		if (
			rows.filter((row) => row.action === action).length >= count ||
			Date.now() - start >= timeoutMs
		)
			return rows
		await new Promise((resolve) => setTimeout(resolve, 50))
	}
}
