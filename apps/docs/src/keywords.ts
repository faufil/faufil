// Les mots de tous les jours d'une page (`motsCles` dans son en-tête : « voiture », « mot de
// passe »), écrits dans la balise `keywords` : la recherche les indexe, la page ne les affiche
// pas. Sans `motsCles`, le champ `keywords` de Docusaurus.
export function keywordsOf(frontMatter: Record<string, unknown>): string[] | string | undefined {
	const words = frontMatter.motsCles
	if (Array.isArray(words)) return words.map(String)
	if (typeof words === 'string') return words
	return frontMatter.keywords as string[] | undefined
}
