// `<input type="datetime-local">` ↔ absolute instants.
//
// First use of `datetime-local` in apps/command, and the conversion is exactly where this
// kind of feature goes wrong: the control speaks in the browser's local wall-clock with no
// timezone attached, while the server is given absolute instants. Reading its value with
// `new Date(value)` looks right and is not — a bare `2026-08-10T14:00` string is parsed as
// *local* by some engines and *UTC* by others, so the same click would query a different
// hour depending on the browser.
//
// Kept pure and tested rather than inline in the JSX, so the rule is pinned rather than
// eyeballed once.

// An instant → what the control must display, in the viewer's own local time. Not
// `toISOString().slice(0, 16)`, which would show UTC and silently shift the displayed hour
// for anyone not on UTC.
export function toDateTimeLocalValue(instant: Date): string {
	const pad = (value: number) => String(value).padStart(2, '0')
	return [
		instant.getFullYear(),
		'-',
		pad(instant.getMonth() + 1),
		'-',
		pad(instant.getDate()),
		'T',
		pad(instant.getHours()),
		':',
		pad(instant.getMinutes()),
	].join('')
}

// What the control gives back → an absolute instant, read explicitly as local time.
// Returns null for an empty or unparseable value: the caller must be able to tell "not
// filled in" from a date, rather than receiving an Invalid Date that poisons every
// comparison downstream.
export function fromDateTimeLocalValue(value: string): Date | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim())
	if (!match) return null
	const [, year, month, day, hours, minutes, seconds] = match
	const instant = new Date(
		Number(year),
		Number(month) - 1,
		Number(day),
		Number(hours),
		Number(minutes),
		Number(seconds ?? 0),
	)
	return Number.isNaN(instant.getTime()) ? null : instant
}

// Whether the two fields currently describe something worth querying. The client refuses
// an inverted interval before sending — the server refuses it too, but a round-trip to
// learn what the form could have said immediately is a worse experience and a wasted read.
export function isValidInterval(from: Date | null, to: Date | null): boolean {
	return from !== null && to !== null && to.getTime() > from.getTime()
}
