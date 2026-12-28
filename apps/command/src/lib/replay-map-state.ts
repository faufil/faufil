import type { ReplayMapState } from '@/lib/replay-track'
import type { LivePosition } from '@/pages/operation-workspace/operation-map-types'

// In replay mode the marker source is the replay state at T (last-known
// ≤ T per Moyen), adapted into the LivePosition shape the live path uses so
// `AssetMarkerView` renders identically. Timestamps are the sample's `capturedAt`
// (inert: the marker's `replay` flag skips the staleness tier).
export function buildReplayPositions(
	replay: ReplayMapState | null | undefined,
	operationId: string,
): Record<string, LivePosition> {
	if (!replay) return {}
	const record: Record<string, LivePosition> = {}
	for (const p of replay.positions) {
		const at = new Date(p.at).toISOString()
		record[p.assetId] = {
			assetId: p.assetId,
			operationId,
			lat: p.lat,
			lon: p.lon,
			accuracy: null,
			heading: p.heading,
			speed: null,
			lastCapturedAt: at,
			createdAt: at,
			updatedAt: at,
			places: [],
		}
	}
	return record
}

// Crew (User↔Asset) active at T, grouped per Moyen — surfaced in the map's replay
// click popup.
export function buildReplayCrewByAssetId(
	replay: ReplayMapState | null | undefined,
): Record<string, { userId: string; userName: string }[]> {
	const record: Record<string, { userId: string; userName: string }[]> = {}
	if (!replay) return record
	for (const member of replay.crew) {
		const list = record[member.assetId] ?? []
		list.push({ userId: member.userId, userName: member.userName })
		record[member.assetId] = list
	}
	return record
}
