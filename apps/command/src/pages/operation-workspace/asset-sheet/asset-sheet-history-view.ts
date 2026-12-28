import {
	type AssetSheetEvent,
	type AssetSheetEventKind,
	type AssetSheetStatus,
	type AssetSheetStatusSegment,
	TRIP_GAP_MIN_DURATION_MS,
} from '@faufil/domain'

import { formatClockTime } from '@/lib/operation-planned-end'

import { type TripDay, tripDays } from './asset-sheet-trip-view'

// The « Historique » tab's arithmetic, kept out of the components.

export const HISTORY_FILTERS = ['all', 'dispatch', 'status', 'message', 'crew'] as const
export type HistoryFilter = (typeof HISTORY_FILTERS)[number]

// « Tout » reads every kind, `other` included (creation, Alertes, Sorties en solo).
export function filterKinds(filter: HistoryFilter): AssetSheetEventKind[] | undefined {
	return filter === 'all' ? undefined : [filter]
}

export function isVisibleUnder(filter: HistoryFilter, kind: AssetSheetEventKind): boolean {
	return filter === 'all' || filter === kind
}

// Events are most recent first; so are the days.
export function groupByDay<T extends { at: Date }>(events: ReadonlyArray<T>) {
	const days: { day: TripDay; events: T[] }[] = []
	for (const event of events) {
		const last = days.at(-1)
		if (last && event.at >= last.day.since && event.at < last.day.until) {
			last.events.push(event)
			continue
		}
		const [day] = tripDays(event.at, 1)
		if (day) days.push({ day, events: [event] })
	}
	return days
}

export interface BandSegment {
	status: AssetSheetStatus | null
	startedAt: Date
	endedAt: Date
	// Percent of the band: as `flex-grow`, a total under 1 would leave the band half empty.
	weight: number
}

export interface BandLayout {
	start: Date
	end: Date
	segments: BandSegment[]
	// `left` in percent of the band.
	ticks: { at: Date; left: number }[]
}

const HOUR_MS = 3_600_000
const MAX_TICKS = 6

// The band runs from the day's first status to its end, or to `now` while it lasts.
export function bandLayout(
	segments: ReadonlyArray<AssetSheetStatusSegment>,
	day: TripDay,
	now: Date,
): BandLayout | null {
	const first = segments[0]
	if (!first) return null
	const close = now < day.until ? now : day.until
	const start = first.startedAt
	const shown = segments.map((segment) => {
		const endedAt = segment.endedAt ?? close
		return { status: segment.status, startedAt: segment.startedAt, endedAt, weight: 0 }
	})
	const end = shown.at(-1)?.endedAt ?? close
	const span = end.getTime() - start.getTime()
	if (span <= 0) return null
	for (const segment of shown) {
		const length = segment.endedAt.getTime() - segment.startedAt.getTime()
		segment.weight = Math.max(0, (length / span) * 100)
	}
	const hours = hourTicks(start, end)
	// Less than an hour: no full hour to name, the two ends instead.
	const ticks =
		hours.length > 0
			? hours
			: [
					{ at: start, left: 0 },
					{ at: end, left: 100 },
				]
	return { start, end, segments: shown, ticks }
}

function hourTicks(start: Date, end: Date) {
	const span = end.getTime() - start.getTime()
	const step = Math.max(1, Math.ceil(span / HOUR_MS / MAX_TICKS))
	const first = new Date(start)
	if (first.getMinutes() || first.getSeconds() || first.getMilliseconds()) {
		first.setHours(first.getHours() + 1, 0, 0, 0)
	}
	// On a long day the hours are spaced out, on multiples of the step.
	while (first.getHours() % step !== 0) first.setHours(first.getHours() + 1)
	const ticks: { at: Date; left: number }[] = []
	for (let tick = first; tick <= end; tick = new Date(tick.getTime() + step * HOUR_MS)) {
		ticks.push({ at: tick, left: ((tick.getTime() - start.getTime()) / span) * 100 })
	}
	return ticks
}

export interface TracePoint {
	lat: number
	lon: number
	capturedAt: Date
}

// Points oldest first, as `position.listHistory` returns them.
export function positionAt(points: ReadonlyArray<TracePoint>, at: Date): TracePoint | null {
	let found: TracePoint | null = null
	for (const point of points) {
		if (point.capturedAt > at) break
		found = point
	}
	return found
}

const FRESH_MS = 5 * 60_000

type Translate = (key: string, values?: Record<string, unknown>) => string

// « Ici à 13:32 » at the position known then; « Dernière position à 13:14 » when it is older.
export function hereMark(t: Translate, at: Date, point: TracePoint, lang: string) {
	const fresh = at.getTime() - point.capturedAt.getTime() <= FRESH_MS
	const label = fresh
		? t('workspace.assetSheet.history.hereAt', { time: formatClockTime(at, lang) })
		: t('workspace.assetSheet.lastPositionAt', { time: formatClockTime(point.capturedAt, lang) })
	return { lat: point.lat, lon: point.lon, label }
}

// No tRPC transformer: the server's dates arrive as strings.
type RawDate<V> = V extends Date ? Date | string : V
type Raw<T> = { [K in keyof T]: RawDate<T[K]> }

export function toEvent(raw: Raw<AssetSheetEvent>): AssetSheetEvent {
	const event = { ...raw, at: new Date(raw.at) } as AssetSheetEvent
	return event.code === 'POSITIONS_RESUMED' ? { ...event, lostAt: new Date(event.lostAt) } : event
}

export function toTracePoint<T extends { capturedAt: Date | string }>(raw: T) {
	return { ...raw, capturedAt: new Date(raw.capturedAt) }
}

export function toSegment(raw: Raw<AssetSheetStatusSegment>): AssetSheetStatusSegment {
	return {
		status: raw.status,
		startedAt: new Date(raw.startedAt),
		endedAt: raw.endedAt === null ? null : new Date(raw.endedAt),
	}
}

export interface TraceLine {
	color: string
	pieces: [number, number][][]
}

// The day's trace in the colour of the status each stretch was in, as capture 08
// draws the Trajets: blue en route, green available. A change of status starts a new line
// from the last point, so the trace stays joined; a gap in the positions cuts it.
export function colorTrace(
	points: ReadonlyArray<TracePoint>,
	segments: ReadonlyArray<AssetSheetStatusSegment>,
	colorOf: (status: AssetSheetStatus | null) => string,
): TraceLine[] {
	const lines: TraceLine[] = []
	let previous: TracePoint | null = null
	for (const point of points) {
		const color = colorOf(statusAt(segments, point.capturedAt))
		const gap = previous && point.capturedAt.getTime() - previous.capturedAt.getTime()
		const cut = gap !== null && gap >= TRIP_GAP_MIN_DURATION_MS
		let line = lines.at(-1)
		if (!line || line.color !== color) {
			const joined = previous && !cut ? [[previous.lon, previous.lat] as [number, number]] : []
			line = { color, pieces: [joined] }
			lines.push(line)
		} else if (cut) {
			line.pieces.push([])
		}
		line.pieces.at(-1)?.push([point.lon, point.lat])
		previous = point
	}
	return lines
}

function statusAt(segments: ReadonlyArray<AssetSheetStatusSegment>, at: Date) {
	const found = segments.find(
		(segment) => segment.startedAt <= at && (segment.endedAt === null || at < segment.endedAt),
	)
	return found?.status ?? null
}
