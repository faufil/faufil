import { PASTILLES, type Pastille } from './pastilles'

// Une pastille `title` se place à côté du titre de la page et sur sa carte, pas près du
// fil d'Ariane. Elle s'écrit aussi dans le texte, `:pastille[Auto-hébergement]`, à côté d'un
// titre de section, d'une limite ou au début d'un paragraphe (src/remark/pastilles.ts).

/** Où une pastille d'en-tête s'affiche. */
export type PastillePlace = NonNullable<Pastille['place']>

/** Les pastilles d'une page à une place donnée. */
export function pastillesAt(values: string[], place: PastillePlace): string[] {
	return values.filter((value) => (PASTILLES[value]?.place ?? 'bar') === place)
}
