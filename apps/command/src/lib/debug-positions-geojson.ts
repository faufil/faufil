import { assignCategoricalColors } from './categorical-colors'

export interface RawPositionPoint {
	userId: string
	userName: string
	lat: number
	lon: number
	capturedAt: string | Date
}

export interface DebugPositionLine {
	userId: string
	userName: string
	color: string
}

// One line per User contributing raw positions to the debugged Asset,
// distinct from the single-line trail (computed/smoothed Asset
// Position). `position.listRaw` returns newest-first (pagination order); each
// user's own points are re-sorted oldest-first here so the line draws in the
// order the crew member actually moved, independent of fetch order.
export function buildDebugPositionsGeoJSON(rows: ReadonlyArray<RawPositionPoint>) {
	const byUser = new Map<string, Array<RawPositionPoint>>()
	for (const row of rows) {
		const group = byUser.get(row.userId)
		if (group) group.push(row)
		else byUser.set(row.userId, [row])
	}

	// Built from exactly `byUser`'s own keys, so every lookup below is
	// guaranteed present — no fallback color needed.
	const colors = assignCategoricalColors([...byUser.keys()])
	const features: Array<{
		type: 'Feature'
		geometry: { type: 'LineString'; coordinates: Array<[number, number]> }
		properties: DebugPositionLine
	}> = []
	const lines: Array<DebugPositionLine> = []

	for (const [userId, color] of colors) {
		const points = byUser.get(userId) as Array<RawPositionPoint>
		const userName = points[0]?.userName ?? ''
		lines.push({ userId, userName, color })

		// A single point can't draw a line — mirrors the trail's own
		// `length >= 2` gate.
		if (points.length < 2) continue

		const sorted = [...points].sort(
			(a, b) => new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime(),
		)
		features.push({
			type: 'Feature' as const,
			geometry: {
				type: 'LineString' as const,
				coordinates: sorted.map((point): [number, number] => [point.lon, point.lat]),
			},
			properties: { userId, userName, color },
		})
	}

	return {
		geoJSON: { type: 'FeatureCollection' as const, features },
		lines,
	}
}
