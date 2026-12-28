import { describe, expect, it } from 'vitest'

import en from './locales/en.json'
import fr from './locales/fr.json'

// glossary.* keeps only the entries a remaining "?" reads: the App PC
// HelpHints still shown (zone-interdite, profil-routage, fraicheur), plus
// `pause`, still read by App Terrain's own HelpTerm (not yet landed — App
// Terrain drops HelpTerm/HelpHint entirely, at which point `pause` leaves too). Every
// other term of the original 44 help points is gone with them;
// role-operation-valeurs left too: the roles hint lists one line per role
// from operationMembers.rolesHint.
describe('glossary.* namespace', () => {
	const REQUIRED_TERMS = ['fraicheur', 'pause', 'profil-routage', 'zone-interdite']

	it('ships every required term in fr.json', () => {
		expect(Object.keys(fr.glossary).sort()).toEqual([...REQUIRED_TERMS].sort())
	})

	it('ships the exact same term keys in en.json as fr.json', () => {
		expect(Object.keys(en.glossary).sort()).toEqual(Object.keys(fr.glossary).sort())
	})

	it.each(REQUIRED_TERMS)('term "%s" has a non-empty term/body in both locales', (term) => {
		for (const locale of [fr, en]) {
			const entry = locale.glossary[term as keyof typeof locale.glossary]
			expect(entry.term.trim().length).toBeGreaterThan(0)
			expect(entry.body.trim().length).toBeGreaterThan(0)
		}
	})
})
