// Minimal language persistence — no `i18next-browser-languagedetector` dependency
// for a one-line concern, same pattern as use-theme.ts's localStorage toggle.

const STORAGE_KEY = 'faufil-language'

export function getStoredLanguage(): string | undefined {
	if (typeof window === 'undefined') return undefined
	return window.localStorage.getItem(STORAGE_KEY) ?? undefined
}

export function setStoredLanguage(language: string): void {
	window.localStorage.setItem(STORAGE_KEY, language)
}
