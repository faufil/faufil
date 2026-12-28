// État de chargement des polices du document. Hors navigateur (tests, SSR) il n'y a
// rien à attendre : toute police compte comme chargée.
export function documentFonts(): FontFaceSet | null {
	return typeof document === 'undefined' || !document.fonts ? null : document.fonts
}

export function isFontLoaded(font: string): boolean {
	return documentFonts()?.check(font) ?? true
}
