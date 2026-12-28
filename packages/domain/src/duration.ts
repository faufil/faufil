// The product's one home for duration logic.
//
// Every duration display but one capped at the minute and became unreadable past the
// hour: a 10-hour route read « ~622 min », a day-old position « il y a 1447 min ». The
// exception — `formatElapsedSince` — was already doing it right, and this module
// generalises its idiom rather than inventing a second one.
//
// That idiom: return a **structured shape, one unit at a time**, and let the caller pick
// the i18n key and plural form. Baking "min"/"h"/"j" in here would put French wording in
// a package that has no business holding any, and would make the English side a
// find-and-replace waiting to go wrong. `formatDurationSeconds`
// and `formatDistanceMeters`, copied in both apps, live here now. A trip's time too.
export * from './trip-duration'

const SECONDS_PER_MINUTE = 60
const SECONDS_PER_HOUR = 3_600
const SECONDS_PER_DAY = 86_400

// One unit, never mixed (no "2 j 3 h"). At these magnitudes the extra unit is noise: what
// a responder needs from « il y a 2 j » is "not today", and the hours would not change
// what they do about it.
export type DurationDisplay =
	// Below a minute where the surface does not show seconds — the ETA's own « < 1 min »,
	// preserved exactly as it rendered before.
	| { unit: 'lessThanMinute' }
	| { unit: 'seconds'; seconds: number }
	| { unit: 'minutes'; minutes: number }
	| { unit: 'hours'; hours: number }
	| { unit: 'days'; days: number }

// The shared escalation. `showSeconds` is the only axis on which the two presentations
// differ below a minute: an age of 13 seconds is worth showing, an ETA of 13 seconds is
// noise on a number that is an estimate to begin with.
function escalate(totalSeconds: number, showSeconds: boolean): DurationDisplay {
	// Clamped at 0 — a timestamp slightly in the future (clock skew between a
	// server stamp and a device) reads as "just now", not as a negative duration. Same
	// precedent as elapsed.ts and relative-time.ts, both of which did this already.
	const seconds = Math.max(0, Math.floor(totalSeconds))

	if (seconds < SECONDS_PER_MINUTE) {
		return showSeconds ? { unit: 'seconds', seconds } : { unit: 'lessThanMinute' }
	}
	if (seconds < SECONDS_PER_HOUR) {
		return { unit: 'minutes', minutes: Math.floor(seconds / SECONDS_PER_MINUTE) }
	}
	if (seconds < SECONDS_PER_DAY) {
		return { unit: 'hours', hours: Math.floor(seconds / SECONDS_PER_HOUR) }
	}
	return { unit: 'days', days: Math.floor(seconds / SECONDS_PER_DAY) }
}

// An estimate — a route ETA. The caller prefixes « ~ »; below a minute it stays « < 1 min »
// rather than counting seconds, which is what it rendered before and the right precision
// for a number that is a guess.
//
// Rounding, not flooring, at the minute boundary: 89 s reading « ~1 min » is the old
// behaviour and the honest one for an estimate. Above a minute the shared escalation
// takes over, so 622 min becomes « ~10 h ».
export function estimatedDuration(seconds: number): DurationDisplay {
	const safe = Math.max(0, seconds)
	if (Math.round(safe / SECONDS_PER_MINUTE) < 1) return { unit: 'lessThanMinute' }
	// Round to the nearest minute first, so a 59.6-minute estimate reads « ~1 h » rather
	// than « ~59 min » — the caller asked for an approximation, not a floor.
	return escalate(Math.round(safe / SECONDS_PER_MINUTE) * SECONDS_PER_MINUTE, false)
}

// An age — « il y a … ». Seconds are shown: a GPS ping is typically seconds old, and
// « il y a 13 s » is exactly what the phone card rendered before.
//
// Floored, not rounded: an age of 119 s is « il y a 1 min », never « 2 min ». Claiming a
// reading is older than it is would be a lie in the one direction that matters — this
// number is what tells someone whether to trust a position.
export function ageDuration(seconds: number): DurationDisplay {
	return escalate(seconds, true)
}

export function ageSince(since: Date, now: Date = new Date()): DurationDisplay {
	return ageDuration((now.getTime() - since.getTime()) / 1000)
}

// "elapsed since the Operation started", kept exactly as it rendered: two units
// (« 1 h 30 min ») rather than one. Deliberately not folded into the escalation above:
// this is an operation's running time, where the extra precision earns its place —
// unlike an ETA or an age, where it is clutter. It lives here so there is one home for
// duration logic, not because it is the same decision.
export type ElapsedDisplay =
	| { unit: 'minutes'; minutes: number }
	| { unit: 'hoursMinutes'; hours: number; minutes: number }
	| { unit: 'days'; days: number }

export function formatElapsedSince(startedAt: Date, now: Date = new Date()): ElapsedDisplay {
	const totalMinutes = Math.max(0, Math.floor((now.getTime() - startedAt.getTime()) / 60_000))
	if (totalMinutes < 60) return { unit: 'minutes', minutes: totalMinutes }

	const totalHours = Math.floor(totalMinutes / 60)
	if (totalHours < 24)
		return { unit: 'hoursMinutes', hours: totalHours, minutes: totalMinutes % 60 }

	return { unit: 'days', days: Math.floor(totalHours / 24) }
}

// « 1,2 km » in French, « 1.2 km » in English: `locale` is required.
export function formatDistanceMeters(meters: number, locale: string): string {
	if (meters < 1000) return `${Math.round(meters)} m`
	const km = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
	return `${km.format(meters / 1000)} km`
}

// The i18n key for a display, so five surfaces cannot drift apart in what they call the
// same duration. Plural forms are i18next's job (`_one`/`_other`) — the key is the same
// either way, which is exactly why the wording does not belong in this package.
export function durationMessageKey(display: DurationDisplay): string {
	switch (display.unit) {
		case 'lessThanMinute':
			return 'common.duration.lessThanMinute'
		case 'seconds':
			return 'common.duration.seconds'
		case 'minutes':
			return 'common.duration.minutes'
		case 'hours':
			return 'common.duration.hours'
		default:
			return 'common.duration.days'
	}
}

// The count a display carries, for interpolation and for i18next's plural selection.
// `lessThanMinute` has none — its message is a fixed phrase.
export function durationCount(display: DurationDisplay): number {
	switch (display.unit) {
		case 'seconds':
			return display.seconds
		case 'minutes':
			return display.minutes
		case 'hours':
			return display.hours
		case 'days':
			return display.days
		default:
			return 0
	}
}
