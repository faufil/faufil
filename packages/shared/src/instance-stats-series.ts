// Pure day-bucketing math behind the Vue d'ensemble's four
// tuiles. Kept DB-free and unit-testable: the two row shapes `instance-stats.ts`
// queries from Postgres (`{ createdAt: Date }[]` for the three "created" series,
// `{ capturedAt: Date, value: number }[]` for the hourly snapshot series) are
// already exactly what these take, so the router-facing module only has to query
// and hand the rows over.
import { z } from 'zod'

export const STATS_SERIES_WINDOW_DAYS = 30

export const instanceStatsSeriesPointSchema = z.object({
	date: z.string(),
	value: z.number().nullable(),
})
export type InstanceStatsSeriesPoint = z.infer<typeof instanceStatsSeriesPointSchema>

const DAY_MS = 24 * 60 * 60 * 1000

// UTC day key (`YYYY-MM-DD`) — the series is day-bucketed regardless of server or
// reader timezone, one canonical instant per day (in the timestamptz-everywhere
// spirit).
function dayKey(date: Date): string {
	return date.toISOString().slice(0, 10)
}

// Midnight UTC of a `YYYY-MM-DD` day key, in epoch ms — the one place that
// parses a key back into an instant, shared by every function below that needs
// a day's boundary rather than just its label.
function dayStartMs(key: string): number {
	return new Date(`${key}T00:00:00.000Z`).getTime()
}

// The trailing `days`-day window's day keys ending on `now`'s own UTC day, oldest
// first — the x-axis every series below is built against.
function windowDayKeys(now: Date, days: number): string[] {
	const end = dayStartMs(dayKey(now))
	return Array.from({ length: days }, (_, i) => dayKey(new Date(end - (days - 1 - i) * DAY_MS)))
}

// Cumulative "how many rows exist as of the end of this day" series — "complet dès
// le premier affichage": a day's value is the ALL-TIME total up to and
// including it, never reset at the window's start, so a young instance's first
// displayed day already shows its real total instead of a misleading zero. `rows`
// is therefore NOT pre-filtered to the window — a row created before it still
// counts toward every day's total.
export function computeCumulativeCreatedSeries(
	rows: { createdAt: Date }[],
	now: Date,
	days: number = STATS_SERIES_WINDOW_DAYS,
): InstanceStatsSeriesPoint[] {
	const sortedTimestamps = rows.map((row) => row.createdAt.getTime()).sort((a, b) => a - b)
	const keys = windowDayKeys(now, days)
	let pointer = 0
	return keys.map((date) => {
		const dayEndExclusive = dayStartMs(date) + DAY_MS
		while (
			pointer < sortedTimestamps.length &&
			(sortedTimestamps[pointer] ?? 0) < dayEndExclusive
		) {
			pointer++
		}
		return { date, value: pointer }
	})
}

// Creations strictly within the trailing `days`-day window (a tile's own "+N sur 30
// jours" line) — distinct from the cumulative series above, which never resets.
export function countCreatedSince(
	rows: { createdAt: Date }[],
	now: Date,
	days: number = STATS_SERIES_WINDOW_DAYS,
): number {
	const cutoff = now.getTime() - days * DAY_MS
	return rows.filter((row) => row.createdAt.getTime() >= cutoff).length
}

// Per-day MAX of a metric sampled by an hourly snapshot (the "Moyens frais" tile) —
// a day with no snapshot is `null`, never an invented zero ("un jour
// sans instantané n'a pas de point").
export function computeMaxDailySeries(
	snapshots: { capturedAt: Date; value: number }[],
	now: Date,
	days: number = STATS_SERIES_WINDOW_DAYS,
): InstanceStatsSeriesPoint[] {
	const maxByDay = new Map<string, number>()
	for (const snapshot of snapshots) {
		const key = dayKey(snapshot.capturedAt)
		const existing = maxByDay.get(key)
		if (existing === undefined || snapshot.value > existing) maxByDay.set(key, snapshot.value)
	}
	return windowDayKeys(now, days).map((date) => ({ date, value: maxByDay.get(date) ?? null }))
}
