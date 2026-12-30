import { describe, expect, it } from 'vitest'

import { leaves } from './locale-leaves'
import { frTexts as fr } from './locale-texts'

// The apps say « vous », never « tu ». No `i` flag: an acronym in
// capitals (TA, TE) is not a pronoun.
const TUTOIEMENT = /(?<![\p{L}'’-])(?:[Tt](?:u|a|on|es|e|oi)(?!\p{L})|[Tt]['’])|-toi(?!\p{L})/u

function valuesWithTutoiement(locale: unknown): string[] {
	return leaves(locale)
		.filter(([, value]) => TUTOIEMENT.test(value))
		.map(([path]) => path)
}

describe('vouvoiement', () => {
	it('no fr value says « tu »', () => {
		expect(valuesWithTutoiement(fr)).toEqual([])
	})

	it('catches the informal pronouns, not the words that contain them', () => {
		expect(
			valuesWithTutoiement({
				a: 'Tu pourras changer ce réglage.',
				b: 'depuis ton logiciel',
				c: 'Reconnecte-toi, puis recommence.',
				d: "Il t'a envoyé un message.",
				e: 'Toutes les tentes, tes',
				f: 'Votre session est fermée. Demandez-le.',
				g: 'Texte, statut, porte-toit',
				h: 'Code TA, zone TE',
			}),
		).toEqual(['a', 'b', 'c', 'd', 'e'])
	})
})
