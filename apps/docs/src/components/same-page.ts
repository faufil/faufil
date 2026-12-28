const withoutSlash = (path: string) => (path.length > 1 ? path.replace(/\/$/, '') : path)

/** Deux adresses de page égales, sans tenir compte de la barre finale ni de l'ancre. */
export const samePage = (a: string, b: string) =>
	withoutSlash(a.split('#')[0]) === withoutSlash(b.split('#')[0])
