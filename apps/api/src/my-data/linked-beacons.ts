import { asc, db, eq, linkedBeacons, operations } from '@faufil/db'

// The beacons her phones declared as linked, in appareils-et-sessions.json. Never the
// channel key: it belongs to the Opération.
export async function linkedBeaconsField(userId: string) {
	const rows = await db
		.select({
			operation: operations.name,
			type: linkedBeacons.type,
			name: linkedBeacons.name,
			model: linkedBeacons.model,
			firmwareVersion: linkedBeacons.firmwareVersion,
			batteryPercent: linkedBeacons.batteryPercent,
			channelOk: linkedBeacons.channelOk,
			connected: linkedBeacons.connected,
			reportedAt: linkedBeacons.reportedAt,
		})
		.from(linkedBeacons)
		.innerJoin(operations, eq(operations.id, linkedBeacons.operationId))
		.where(eq(linkedBeacons.userId, userId))
		.orderBy(asc(linkedBeacons.reportedAt))
	return {
		balisesReliees: rows.map((row) => ({
			operation: row.operation,
			type: row.type,
			nom: row.name,
			modele: row.model,
			version: row.firmwareVersion,
			batterie: row.batteryPercent,
			canalBon: row.channelOk,
			reliee: row.connected,
			heure: row.reportedAt,
		})),
	}
}
