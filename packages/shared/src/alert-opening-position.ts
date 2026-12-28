// Where an Alerte opens, copied onto it: it records where the person was lost, even if the
// Moyen moves afterwards. The last reading of `userId` (who sends the SOS,
// or is out in a Sortie en solo) on this Moyen, with its own battery: a dispersed crew's
// centre can be far from that person. With no such reading, the Moyen's position and the
// battery of its latest raw reading (sampled at send time, not in `asset_positions`).
// Shared by the SOS (`routers/alert.ts`) and the server-side triggers.
import { and, assetPositions, db, desc, eq, positions } from '@faufil/db'

async function latestReading(assetId: string, userId?: string | null) {
	const [reading] = await db
		.select({
			lat: positions.lat,
			lon: positions.lon,
			capturedAt: positions.capturedAt,
			batteryLevel: positions.batteryLevel,
		})
		.from(positions)
		.where(and(eq(positions.assetId, assetId), userId ? eq(positions.userId, userId) : undefined))
		.orderBy(desc(positions.capturedAt))
		.limit(1)
	return reading
}

export async function lastKnownPosition(assetId: string, userId: string | null) {
	const own = userId ? await latestReading(assetId, userId) : undefined
	const [position] = own
		? [own]
		: await db
				.select({
					lat: assetPositions.lat,
					lon: assetPositions.lon,
					capturedAt: assetPositions.lastCapturedAt,
				})
				.from(assetPositions)
				.where(eq(assetPositions.assetId, assetId))
	const batteryLevel = own ? own.batteryLevel : (await latestReading(assetId))?.batteryLevel
	return {
		lastLat: position?.lat ?? null,
		lastLon: position?.lon ?? null,
		lastCapturedAt: position?.capturedAt ?? null,
		lastBatteryLevel: batteryLevel ?? null,
	}
}
