// The trail points one recompute writes: one row
// per raw reading of the batch, each judged at its own instant against the other
// contributors' readings nearest to it, so a lot sent after a gap no longer zigzags
// between two phones of the same car. On a single-contributor Moyen, the point is the reading
// itself. Without a batch (direct callers, tests), one row from the current position.
//
// Each point also says which reading it was judged at and whether the crew was
// dispersed then: the arrival and the departure look at the person, not the centre.
import {
	type CrewApartnessLookup,
	type CrewContributor,
	type CrewPosition,
	type CrewReading,
	computeCrewPosition,
	generateId,
} from '@faufil/domain'

import type { JudgedPoint } from './judged-point'

export type TrailRow = {
	id: string
	assetId: string
	operationId: string
	lat: number
	lon: number
	heading: number | null
	speed: number | null
	// The GPS instant of this specific reading, not the batch's or the current position's:
	// see the column's own comment.
	capturedAt: Date
}

export function crewTrailPoints(
	ids: { assetId: string; operationId: string },
	contributors: ReadonlyArray<CrewContributor>,
	current: CrewPosition,
	batchReadings: ReadonlyArray<CrewReading> | undefined,
	apartAtLastReading: CrewApartnessLookup,
): { rows: Array<TrailRow>; judged: Array<JudgedPoint> } {
	const rowOf = (point: Omit<TrailRow, 'id' | 'assetId' | 'operationId'>): TrailRow => ({
		id: generateId(),
		...ids,
		lat: point.lat,
		lon: point.lon,
		heading: point.heading,
		speed: point.speed,
		capturedAt: point.capturedAt,
	})
	if (!batchReadings || batchReadings.length === 0) {
		const row = rowOf({ ...current, capturedAt: current.lastCapturedAt })
		// No reading to judge but the places themselves: while dispersed, each one counts.
		const judged: Array<JudgedPoint> = current.dispersed
			? current.places.map(({ reading }) => ({ ...row, reading, dispersed: true }))
			: [row]
		return { rows: [row], judged }
	}
	const rows: Array<TrailRow> = []
	const judged: Array<JudgedPoint> = []
	for (const reading of batchReadings) {
		const point = computeCrewPosition(contributors, reading.capturedAt, { apartAtLastReading })
		const row = rowOf({ ...(point ?? reading), capturedAt: reading.capturedAt })
		rows.push(row)
		judged.push({ ...row, reading, dispersed: point?.dispersed ?? false })
	}
	return { rows, judged }
}
