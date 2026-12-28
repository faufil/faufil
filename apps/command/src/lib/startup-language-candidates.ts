import { getBrowserLanguageCandidates } from './browser-language'

// A link sent in one language (the provisioning invite email) carries `?lang=`.
// It comes before the browser's own languages; read at startup, never stored. An
// unknown value is skipped by `resolveInitialLocale` like any unshipped browser language.
export function getStartupLanguageCandidates(): readonly string[] {
	const browser = getBrowserLanguageCandidates()
	if (typeof window === 'undefined') return browser
	const link = new URLSearchParams(window.location.search).get('lang')
	return link ? [link, ...browser] : browser
}
