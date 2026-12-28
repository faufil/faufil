// First-launch resolution: a device/browser reports a list of
// preferred language tags, and Faufil ships a fixed set of locales — this picks the
// first candidate that matches one of them, falling back to French. Shared by both
// apps so a third locale, if it ever ships, is one line here rather than a change in
// two places.
//
// Deliberately does NOT read any stored preference itself: that lookup differs per
// app (localStorage vs AsyncStorage) and the stored preference is sovereign:
// once set, the device's own language is never consulted again. Each app checks its
// stored preference first and only falls back to this when there isn't one.

export const SUPPORTED_LOCALES = ['fr', 'en'] as const

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number]

const DEFAULT_LOCALE: SupportedLocale = 'fr'

function isSupportedLocale(candidate: string): candidate is SupportedLocale {
	return (SUPPORTED_LOCALES as readonly string[]).includes(candidate)
}

// A language tag's base subtag: `en-GB` → `en`, `fr_CA` → `fr`. Both separators are
// handled here rather than normalized by each caller — `navigator.languages` uses
// hyphens, RN's `I18nManager.localeIdentifier` uses an underscore.
function baseSubtag(tag: string): string {
	return (tag.split(/[-_]/)[0] ?? '').toLowerCase()
}

export function resolveInitialLocale(
	candidates: readonly (string | null | undefined)[] | null | undefined,
): SupportedLocale {
	for (const candidate of candidates ?? []) {
		if (!candidate) continue
		const base = baseSubtag(candidate)
		if (isSupportedLocale(base)) return base
	}
	return DEFAULT_LOCALE
}
