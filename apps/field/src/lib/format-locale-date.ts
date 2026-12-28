// date/time formatting must follow the language the app was switched to
// (i18next's resolved `language`), never the device's system locale.
// `Intl.DateTimeFormat(undefined, …)` and `Date#toLocaleString()`/`toLocaleDateString()`
// all fall back to the device locale when given no explicit tag, so a user who picks
// FR on an `en-US` phone still saw `8/25/26, 6:06 PM`. Pass `i18n.language` (from
// `useTranslation()`) explicitly instead — it's always 'fr' or 'en' (see
// `packages/i18n`), and switching language in-app re-renders through the same `t`/`i18n`
// dependency, so the format updates without a restart.

export function formatLocaleDateTime(language: string, date: Date): string {
	return new Intl.DateTimeFormat(language, { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

export function formatLocaleDate(language: string, date: Date): string {
	return new Intl.DateTimeFormat(language, { dateStyle: 'short' }).format(date)
}

// A group's footer in a channel's bubble list carries only the time (the day
// separator above the group already says the day), so it needs the time half of
// `formatLocaleDateTime` on its own.
export function formatLocaleTime(language: string, date: Date): string {
	return new Intl.DateTimeFormat(language, { timeStyle: 'short' }).format(date)
}
