import { and, connectorDetectedDevices, db, eq, lt, sql } from '@faufil/db'
import { generateId } from '@faufil/domain'

// A device sending with a Connector's key without being enrolled. Only its
// identifier, name and when are kept, never a position.
export const MAX_DETECTED_DEVICES_PER_CONNECTOR = 500
export const DETECTED_DEVICE_RETENTION_DAYS = 7

// Records (or refreshes) a detected device. A new one past the cap of 500 is not kept,
// so a flood of random identifiers cannot grow the table. Returns whether it is recorded.
export async function recordDetectedDevice(input: {
	connectorId: string
	deviceId: string
	name: string | null
	seenAt: Date
}): Promise<boolean> {
	return db.transaction(async (tx) => {
		const updated = await tx
			.update(connectorDetectedDevices)
			.set({
				name: input.name ?? sql`${connectorDetectedDevices.name}`,
				lastSeenAt: sql`greatest(${connectorDetectedDevices.lastSeenAt}, ${input.seenAt})`,
			})
			.where(
				and(
					eq(connectorDetectedDevices.connectorId, input.connectorId),
					eq(connectorDetectedDevices.deviceId, input.deviceId),
				),
			)
			.returning({ id: connectorDetectedDevices.id })
		if (updated.length > 0) return true

		// Serialises the count-then-insert per Connector.
		await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${input.connectorId}))`)
		const [{ count }] = await tx
			.select({ count: sql<number>`count(*)::int` })
			.from(connectorDetectedDevices)
			.where(eq(connectorDetectedDevices.connectorId, input.connectorId))
		if (count >= MAX_DETECTED_DEVICES_PER_CONNECTOR) return false

		const inserted = await tx
			.insert(connectorDetectedDevices)
			.values({
				id: generateId(),
				connectorId: input.connectorId,
				deviceId: input.deviceId,
				name: input.name,
				firstSeenAt: input.seenAt,
				lastSeenAt: input.seenAt,
			})
			.onConflictDoNothing()
			.returning({ id: connectorDetectedDevices.id })
		return inserted.length > 0
	})
}

// Run by the daily retention sweep: a detected device is erased 7 days after its last reading.
export async function purgeStaleDetectedDevices(now = new Date()): Promise<number> {
	const cutoff = new Date(now.getTime() - DETECTED_DEVICE_RETENTION_DAYS * 86_400_000)
	const deleted = await db
		.delete(connectorDetectedDevices)
		.where(lt(connectorDetectedDevices.lastSeenAt, cutoff))
		.returning({ id: connectorDetectedDevices.id })
	return deleted.length
}
