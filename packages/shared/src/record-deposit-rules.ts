// The Operation's rules a deposited record must pass, whatever path it took (SMS or beacon).
import { alerts, and, assignments, db, eq, gte, isNull, lte, or } from '@faufil/db'

import { type PauseInterval, resolveAssetPauseIntervals } from './position-report'

// The record keeps whole minutes, and a phone's clock may run a little ahead.
export const CLOCK_TOLERANCE_MS = 60_000

/** The author was on this Moyen at the record's time (a minute of the record's rounding). */
export async function wasAssigned(operationId: string, userId: string, assetId: string, at: Date) {
	const [row] = await db
		.select({ id: assignments.id })
		.from(assignments)
		.where(
			and(
				eq(assignments.operationId, operationId),
				eq(assignments.userId, userId),
				eq(assignments.assetId, assetId),
				lte(assignments.startedAt, new Date(at.getTime() + CLOCK_TOLERANCE_MS)),
				or(isNull(assignments.endedAt), gte(assignments.endedAt, at)),
			),
		)
		.limit(1)
	return row !== undefined
}

// The record keeps the minute only: a Pause that starts or ends within it counts, since in Pause
// only the SOS goes, by SMS as by beacon.
export function overlapsPause(intervals: PauseInterval[], at: Date): boolean {
	const minuteEnd = at.getTime() + 60_000
	return intervals.some(
		({ start, end }) => start.getTime() < minuteEnd && (end === null || end > at),
	)
}

// A SOS ends the Pause. Relayed, it reaches the server late, so the Pause ends at
// the SOS's own time (from its record, or its opening for the queue's), not at the deposit:
// the positions sent after it are not in Pause.
export async function pausesEndedBySos(assetId: string): Promise<PauseInterval[]> {
	const intervals = await resolveAssetPauseIntervals(assetId)
	const raised = await db
		.select({ capturedAt: alerts.lastCapturedAt, openedAt: alerts.openedAt })
		.from(alerts)
		.where(and(eq(alerts.assetId, assetId), eq(alerts.cause, 'sos')))
	const times = raised.flatMap((row) =>
		row.capturedAt ? [row.capturedAt, row.openedAt] : [row.openedAt],
	)
	return intervals.map(({ start, end }) => {
		const cut = times.filter((time) => time >= start && (end === null || time < end))
		if (cut.length === 0) return { start, end }
		return { start, end: new Date(Math.min(...cut.map((time) => time.getTime()))) }
	})
}
