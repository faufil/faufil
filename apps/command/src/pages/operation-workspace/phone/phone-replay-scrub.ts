// The Rejeu's slider on a phone, pure. A finger on a 330 px track covers a
// whole Operation, a minute or less per pixel: on the track the time follows the finger, and
// raised above it the same move covers 4, then 16 times less time, so any minute is reachable.

export const MINUTE_MS = 60_000

/** Rise above the track (px) from which the finger moves the time 4, then 16 times slower. */
const FINE_BANDS: ReadonlyArray<{ rise: number; rate: number }> = [
	{ rise: 140, rate: 1 / 16 },
	{ rise: 56, rate: 1 / 4 },
]

/** The time under `x` on a track, clamped to its ends. */
export function timeAtX(
	x: number,
	track: { left: number; width: number },
	from: number,
	to: number,
): number {
	const ratio = track.width > 0 ? (x - track.left) / track.width : 0
	return from + Math.min(1, Math.max(0, ratio)) * (to - from)
}

/** The nearest whole minute, inside the bounds. The live edge itself stays reachable. */
export function snapToMinute(time: number, from: number, to: number): number {
	if (time >= to) return to
	const snapped = from + Math.round((time - from) / MINUTE_MS) * MINUTE_MS
	return Math.min(to, Math.max(from, snapped))
}

/** How much of the finger's move the time follows, by its height above the track. */
export function scrubRate(rise: number): number {
	return FINE_BANDS.find((band) => rise >= band.rise)?.rate ?? 1
}

/** The time after the finger moved `dx` px at `rise` px above a track `width` px wide. */
export function scrubStep(params: {
	time: number
	dx: number
	rise: number
	width: number
	from: number
	to: number
}): number {
	const { time, dx, rise, width, from, to } = params
	if (width <= 0) return time
	const next = time + (dx / width) * (to - from) * scrubRate(rise)
	return Math.min(to, Math.max(from, next))
}

type Instant = Date | string // a tRPC read sends its dates as ISO strings

/** The status segment that covers `time`, or null before the Moyen's first status. The last
 * segment of a window read up to the live edge stays open past its end. */
export function statusSegmentAt<T extends { startedAt: Instant; endedAt: Instant | null }>(
	segments: ReadonlyArray<T>,
	time: number,
): T | null {
	const ms = (instant: Instant) => new Date(instant).getTime()
	const covering = segments.find(
		(segment) =>
			ms(segment.startedAt) <= time && (segment.endedAt === null || time < ms(segment.endedAt)),
	)
	if (covering) return covering
	const last = segments.at(-1)
	return last && ms(last.startedAt) <= time ? last : null
}
