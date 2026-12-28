import { describe, expect, it } from 'vitest'
import { DocType, type IndexDoc, type RawResult, groupByPage } from '../src/search/page-results'

// Le regroupement des résultats par page, sur des résultats écrits à la main.

const title = (i: number, t: string, u: string, section?: string): IndexDoc => ({
	i,
	t,
	u,
	b: section ? [section] : [],
})

const SOS = title(1, 'SOS', '/securite/sos', 'Sécurité')
const SOLO = title(2, 'Partir en solo', '/securite/partir-en-solo', 'Sécurité')
const MOYENS = title(3, 'Moyens et équipes', '/equipe/moyens-et-equipes', 'Équipe')

const hit = (type: number, document: Partial<IndexDoc>, page: IndexDoc | false): RawResult => ({
	document: { i: 0, t: '', u: page ? page.u : '', ...document },
	type,
	page,
	tokens: ['sos'],
	metadata: {},
})

describe('résultats par page', () => {
	it('une carte par page, dans l’ordre où la page apparaît d’abord', () => {
		const pages = groupByPage([
			hit(DocType.Content, { i: 10, t: 'Un SOS part…', s: 'Partir', h: '#partir' }, SOLO),
			hit(DocType.Title, SOS, false),
			hit(DocType.Content, { i: 11, t: 'Lever son SOS…', s: 'Lever', h: '#lever' }, SOS),
			hit(DocType.Content, { i: 12, t: 'Le SOS en solo…', s: 'Limites', h: '#limites' }, SOLO),
		])
		expect(pages.map((p) => p.url)).toEqual(['/securite/sos', '/securite/partir-en-solo'])
		expect(pages[0]).toMatchObject({ title: 'SOS', section: 'Sécurité' })
		expect(pages[1].shortcuts.map((s) => s.label)).toEqual(['Partir', 'Limites'])
	})

	it('une page trouvée par son titre ou ses mots-clés passe devant', () => {
		const pages = groupByPage([
			hit(DocType.Heading, { i: 20, t: 'Le véhicule', h: '#vehicule' }, SOLO),
			hit(DocType.Keywords, { i: 3, t: 'voiture, véhicule', s: MOYENS.t }, MOYENS),
		])
		expect(pages.map((p) => p.url)).toEqual([
			'/equipe/moyens-et-equipes',
			'/securite/partir-en-solo',
		])
		expect(pages[0].title).toBe('Moyens et équipes')
	})

	it('garde le premier paragraphe en extrait et au plus trois raccourcis, sans le plan de page', () => {
		const sections = ['À quoi ça sert', 'Côté terrain', 'Envoyer', 'Lever', 'Traiter', 'Annuler']
		const pages = groupByPage(
			sections.map((s, n) =>
				hit(DocType.Content, { i: 30 + n, t: `texte ${n}`, s, h: `#s${n}` }, SOS),
			),
		)
		expect(pages[0].excerpt?.document.t).toBe('texte 0')
		expect(pages[0].shortcuts.map((s) => s.label)).toEqual(['Envoyer', 'Lever', 'Traiter'])
	})
})
