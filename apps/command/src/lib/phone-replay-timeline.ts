// Pure helpers behind the timeline of a replayed Suivi: the zoom window,
// the time and delay scales, the hour ticks and the Check-ins of a Sortie en solo. Everything works on milliseconds since the epoch.
import { INSTANTANEOUS_FRAME_MAX_LAG_SECONDS, REPLAY_GAP_MS } from '@faufil/domain'

import { type ReplayViewPoint, nearestPointIndex } from './phone-replay-view'

export interface TimeWindow {
	from: number
	to: number
}

export const REPLAY_SPEEDS = [60, 240, 960] as const
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number]

const MINUTE = 60_000
export const REPLAY_ZOOMS = ['all', 'hour', 'quarter'] as const
export type ReplayZoom = (typeof REPLAY_ZOOMS)[number]
const ZOOM_MS: Record<Exclude<ReplayZoom, 'all'>, number> = {
	hour: 60 * MINUTE,
	quarter: 15 * MINUTE,
}

/** The part of the Suivi on screen: the whole of it, or an hour or 15 min around `center`. */
export function zoomWindow(span: TimeWindow, zoom: ReplayZoom, center: number): TimeWindow {
	if (zoom === 'all' || span.to - span.from <= ZOOM_MS[zoom]) return span
	const width = ZOOM_MS[zoom]
	const from = Math.min(Math.max(center - width / 2, span.from), span.to - width)
	return { from, to: from + width }
}

/** The narrowest zoom that holds a stretch of `ms`, to look at an episode. */
export function zoomFor(ms: number): ReplayZoom {
	if (ms <= ZOOM_MS.quarter * 0.8) return 'quarter'
	if (ms <= ZOOM_MS.hour * 0.8) return 'hour'
	return 'all'
}

/** Pixel position of an instant across `width`. */
export function timeToX(window: TimeWindow, width: number, at: number): number {
	const span = window.to - window.from
	return span <= 0 ? 0 : ((at - window.from) / span) * width
}

export function xToTime(window: TimeWindow, width: number, x: number): number {
	if (width <= 0) return window.from
	const clamped = Math.min(Math.max(x, 0), width)
	return window.from + (clamped / width) * (window.to - window.from)
}

const LOG_MAX = Math.log10(3600)
/** The delay row: a logarithmic scale from 1 s (0) to 1 h (1). Under a second sits at 0. */
export function lagFraction(lagSeconds: number): number {
	return Math.min(Math.max(Math.log10(Math.max(lagSeconds, 1)) / LOG_MAX, 0), 1)
}

const TICK_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 180, 360].map((minutes) => minutes * MINUTE)

/** Round local times (09:00, 09:30…) across the window, at most nine of them. */
export function timeTicks(window: TimeWindow, target = 9): number[] {
	const span = window.to - window.from
	if (span <= 0) return []
	const step =
		TICK_STEPS.find((candidate) => span / candidate <= target) ?? (TICK_STEPS.at(-1) as number)
	const midnight = new Date(window.from)
	midnight.setHours(0, 0, 0, 0)
	const ticks: number[] = []
	for (
		let at = midnight.getTime() + Math.ceil((window.from - midnight.getTime()) / step) * step;
		at <= window.to;
		at += step
	) {
		ticks.push(at)
	}
	return ticks
}

/** Indices of the points captured inside the window, as a half-open range. */
export function pointRange(
	points: readonly ReplayViewPoint[],
	window: TimeWindow,
): [number, number] {
	if (points.length === 0) return [0, 0]
	const first = nearestPointIndex(points, window.from)
	const start = (points[first] as ReplayViewPoint).capturedAt < window.from ? first + 1 : first
	let end = nearestPointIndex(points, window.to)
	if ((points[end] as ReplayViewPoint).capturedAt <= window.to) end += 1
	return [start, Math.max(start, end)]
}

export const isLive = (point: ReplayViewPoint) =>
	point.lagSeconds <= INSTANTANEOUS_FRAME_MAX_LAG_SECONDS

/** The point the cursor reads: the nearest one, unless the cursor sits in a gap. */
export function pointAt(points: readonly ReplayViewPoint[], at: number): ReplayViewPoint | null {
	if (points.length === 0) return null
	const point = points[nearestPointIndex(points, at)] as ReplayViewPoint
	return Math.abs(point.capturedAt - at) > REPLAY_GAP_MS / 2 ? null : point
}

/** About two points a pixel: enough for a line `width` pixels wide. */
export function thinOut<T>(items: readonly T[], width: number): readonly T[] {
	const keep = Math.max(1, Math.floor(width * 2))
	if (items.length <= keep) return items
	const every = Math.ceil(items.length / keep)
	return items.filter((_, index) => index % every === 0 || index === items.length - 1)
}

type Instant = Date | string
const ms = (value: Instant) => new Date(value).getTime()

export interface ReplayOuting {
	startedAt: Instant
	plannedEndAt: Instant
	endedAt: Instant | null
	checkInIntervalMinutes: number
	graceMinutes: number
	checkIns: readonly { capturedAt: Instant; receivedAt: Instant }[]
}

export interface OutingMark {
	from: number
	to: number
	/** Each Check-in where it was made, with how late it reached the server past its deadline
	 * and the grace (null: in time). */
	checkIns: { at: number; lateSeconds: number | null }[]
}

/**
 * A Sortie en solo on the timeline, its deadlines counted as the server does: the next one
 * runs from the Check-in's reception, capped by the planned end while it is ahead.
 * « Pas de réseau pendant 2 h » is not kept, so a Check-in it covered can read late.
 */
export function outingMark(outing: ReplayOuting, end: number): OutingMark {
	const interval = outing.checkInIntervalMinutes * MINUTE
	const grace = outing.graceMinutes * MINUTE
	const plannedEnd = ms(outing.plannedEndAt)
	const capped = (from: number) =>
		from < plannedEnd && plannedEnd < from + interval ? plannedEnd : from + interval
	let due = Math.min(ms(outing.startedAt) + interval, plannedEnd)
	const checkIns = outing.checkIns.map((checkIn) => {
		const received = ms(checkIn.receivedAt)
		const late = received > due + grace ? (received - due) / 1000 : null
		due = capped(received)
		return { at: ms(checkIn.capturedAt), lateSeconds: late }
	})
	return {
		from: ms(outing.startedAt),
		to: outing.endedAt ? ms(outing.endedAt) : end,
		checkIns,
	}
}
