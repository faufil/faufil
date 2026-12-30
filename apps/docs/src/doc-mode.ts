// Le choix « Cloud | Auto-hébergement » de la documentation. Le HTML construit contient les
// deux versions ; un script dans `<head>` pose `data-doc-mode` sur `<html>` avant l'affichage,
// comme le thème sombre, et le CSS (`src/css/doc-mode.css`) masque ce qui ne concerne pas le mode.
// Sans JavaScript, l'attribut manque : tout s'affiche, avec les pastilles.

export type DocMode = 'cloud' | 'self'

export const DOC_MODES: readonly DocMode[] = ['cloud', 'self']

/** Cloud au départ. */
export const DEFAULT_DOC_MODE: DocMode = 'cloud'

/** La clé du choix dans `localStorage`, la même pour les deux langues. */
export const DOC_MODE_KEY = 'faufil-doc-mode'

export const DOC_MODE_ATTRIBUTE = 'data-doc-mode'

/** La pastille qui réserve une page à l'auto-hébergement : pas de seconde liste à tenir. */
export const SELF_HOSTED_PASTILLE = 'Auto-hébergement'

export const isDocMode = (value: unknown): value is DocMode =>
	typeof value === 'string' && (DOC_MODES as readonly string[]).includes(value)

/** Une page réservée à l'auto-hébergement : son en-tête porte `pastilles: [Auto-hébergement]`. */
export const isSelfHostedPage = (pastilles: readonly string[] | undefined): boolean =>
	pastilles?.includes(SELF_HOSTED_PASTILLE) ?? false

/**
 * Le script de `<head>`. Il lit le choix gardé, Cloud sinon, et le pose sur `<html>` avant que
 * la page s'affiche. Un navigateur qui refuse `localStorage` reste en Cloud, sans erreur.
 */
export const DOC_MODE_HEAD_SCRIPT = `(function(){var m='${DEFAULT_DOC_MODE}';try{var s=localStorage.getItem('${DOC_MODE_KEY}');if(s==='cloud'||s==='self')m=s}catch(e){}document.documentElement.setAttribute('${DOC_MODE_ATTRIBUTE}',m)})()`

/**
 * Les pages précédente et suivante en mode Cloud : celles du menu, sans les pages
 * d'auto-hébergement. `pages` est le menu à plat, dans l'ordre. `undefined` quand la page
 * elle-même est réservée à l'auto-hébergement ou absente du menu : elle garde l'ordre du menu.
 */
export function cloudNeighbours<T>(
	pages: readonly T[],
	current: (page: T) => boolean,
	isSelfHosted: (page: T) => boolean,
): { previous?: T; next?: T } | undefined {
	const index = pages.findIndex(current)
	if (index === -1 || isSelfHosted(pages[index])) return undefined
	const before = pages.slice(0, index).filter((page) => !isSelfHosted(page))
	const after = pages.slice(index + 1).filter((page) => !isSelfHosted(page))
	return { previous: before.at(-1), next: after[0] }
}
