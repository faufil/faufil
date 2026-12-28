import { z } from 'zod'

// The time interval the Supervision drill-down reads over.
//
// It replaces a 1/6/24h window that could only ever mean "the last N hours". That made
// the one gesture supervision is actually for impossible: "something happened yesterday
// between 14:00 and 16:00, show me". The window had no upper bound at all — every read
// ended at *now*.
//
// One definition, shared by both procedures it governs (raw frames and the uploaded
// diagnostic log), because they are driven by a single control on screen: two schemas
// would be two chances for them to disagree about what a valid interval is, on a panel
// whose whole point is that the three surfaces show the same period.

// The widest interval that may be read in one go. This is a read of `positions`, not an
// export — the cap exists so a mistyped year cannot ask for a table scan. Seven days is
// generous next to the 24h that was the previous maximum, and still small enough that the
// keyset pagination underneath stays the thing doing the work.
export const MAX_SUPERVISION_INTERVAL_MS = 7 * 24 * 3_600_000

export const supervisionIntervalSchema = z
	.object({
		// `z.coerce.date()`, not `z.date()`: this is a tRPC *input*, and this repo
		// has no data transformer (no superjson), so inputs arrive as bare JSON over the
		// GET query string. The client emits an ISO string; `z.date()` demands a `Date`
		// instance and can therefore never validate over the wire (400 in prod). `coerce`
		// turns the ISO string into a `Date` (and passes a real `Date` through unchanged,
		// so in-process `createCaller` callers keep working).
		from: z.coerce.date(),
		to: z.coerce.date(),
	})
	// An inverted or empty interval is refused rather than silently normalised: swapping
	// the bounds for the caller would hide a real mistake — an operator who typed the
	// dates the wrong way round would get results and never learn they had.
	.refine((interval) => interval.to > interval.from, {
		message: 'The end of the interval must be strictly after its start.',
		path: ['to'],
	})
	.refine(
		(interval) => interval.to.getTime() - interval.from.getTime() <= MAX_SUPERVISION_INTERVAL_MS,
		{ message: 'The interval is wider than the 7-day maximum.', path: ['to'] },
	)

export type SupervisionInterval = z.infer<typeof supervisionIntervalSchema>

// The audit registry is the trace of "who consulted whose precise position, and
// over what period". A description that loses the period degrades the registry, so the
// interval is written in full rather than as a duration.
//
// ISO-8601 with its offset: unambiguous about the timezone, which « fenêtre 6h » never had
// to be because it was implicitly "up to now". A reader of the registry months later has
// no other way to know what was actually looked at.
export function describeInterval(interval: SupervisionInterval): string {
	return `${interval.from.toISOString()} → ${interval.to.toISOString()}`
}

// How fresh a frame's arrival must be for it to count as *instantaneous* rather
// than replayed.
//
// Two natures of frame sit in the same table with nothing to tell them apart by eye: a
// position captured and sent in the same breath, and one captured during an outage,
// queued on the device (`position-report-queue.ts`) and sent much later to fill the
// gap. The second kind is precious for reconstructing a route after the fact and
// catastrophic for judging a Tracker's health — it fills the holes, and makes a device
// that was in fact silent look like it was transmitting continuously.
//
// 10s. The 60s originally chosen here (aligned on App Terrain's
// `HEARTBEAT_INTERVAL_SECONDS`) proved too loose in the field on 12/08/2026: at a minute,
// queued catch-up frames from a just-ended outage still counted as "instantaneous" and
// masked the very silence the filter exists to expose. 10s keeps only frames that left in
// the wake of their capture. The earlier worry — that 10s would drop live frames on a
// degraded network — is acceptable: on degraded ground those frames are, precisely, not
// instantaneous, and the unfiltered view remains one toggle away. A threshold adjustable
// on screen is still rejected (one more control, and two operators would stop seeing the
// same thing).
//
// A single named constant, referenced by both the SQL predicate and the text shown to the
// operator, so the number on screen cannot drift from the number being applied.
export const INSTANTANEOUS_FRAME_MAX_LAG_SECONDS = 10
