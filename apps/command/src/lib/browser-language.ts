// The browser's own preferred-language list, consulted only when there is no
// stored preference yet (resolve-app-language.ts). `navigator.languages` is the ordered
// list modern browsers expose; `navigator.language` is the single-value fallback for the
// rare browser that only implements that one.
export function getBrowserLanguageCandidates(): readonly string[] {
	if (typeof navigator === 'undefined') return []
	if (navigator.languages && navigator.languages.length > 0) return navigator.languages
	return navigator.language ? [navigator.language] : []
}
