import {
	type DurationDisplay,
	ageDuration,
	ageSince,
	durationCount,
	durationMessageKey,
	estimatedDuration,
} from '@faufil/domain'

type Translate = (key: string, options?: Record<string, unknown>) => string

// The i18n adapter over @faufil/domain's duration escalation. The escalation
// itself is shared; the wording is not, and must not be: putting French in a package
// consumed by the server would be a layering mistake, and the plural forms belong to
// i18next. Was duplicated verbatim in both apps' own `lib/duration-label.ts` until it
// moved here — its home is `@faufil/i18n`, not `@faufil/domain`, for that same reason.
// Thin on purpose — one line per shape. Everything worth testing lives in the domain
// module and is tested there. A trip's time, « 1 h 39 », lives next door.
export * from './trip-duration-label'

export function formatDuration(t: Translate, display: DurationDisplay): string {
	if (display.unit === 'lessThanMinute') return t(durationMessageKey(display))
	return t(durationMessageKey(display), { count: durationCount(display) })
}

// A route ETA: « ~10 h ». The tilde lives here rather than in the i18n string so a single
// escalation serves both presentations.
export function formatEta(t: Translate, seconds: number): string {
	const display = estimatedDuration(seconds)
	if (display.unit === 'lessThanMinute') return formatDuration(t, display)
	return `~${formatDuration(t, display)}`
}

// An age, without the tilde: « 13 s », « 2 h », « 3 j ».
export function formatAge(t: Translate, seconds: number): string {
	return formatDuration(t, ageDuration(seconds))
}

export function formatAgeSince(t: Translate, since: Date, now: Date = new Date()): string {
	return formatDuration(t, ageSince(since, now))
}
