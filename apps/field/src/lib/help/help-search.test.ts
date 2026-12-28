import type { HelpPageContent } from './help-content'
import { orderedPages } from './help-content'
import { foldForSearch, searchHelp } from './help-search'

const page = (overrides: Partial<HelpPageContent>): HelpPageContent => ({
	id: 'x',
	rubric: 'carte',
	order: 1,
	title: 'Titre',
	label: 'Titre',
	description: 'Résumé.',
	icon: 'map-pin',
	intro: [],
	sections: [],
	related: [],
	...overrides,
})

const paragraph = (text: string) => ({ type: 'p' as const, spans: [{ text }] })

describe('searchHelp', () => {
	it('ignores accents and case, and keeps the accents of the sentence it shows', () => {
		const pages = [
			page({
				id: 'carte/hors-ligne',
				sections: [
					{ title: 'Sans réseau', blocks: [paragraph('Vérifiez la Météo. Puis partez.')] },
				],
			}),
		]
		const [result] = searchHelp(pages, 'meteo') ?? []
		expect(result.sentence).toBe('Vérifiez la Météo.')
		expect(result.sentence.slice(...(result.highlight ?? [0, 0]))).toBe('Météo')
		expect(result.section).toBe('Sans réseau')
	})

	it('needs two characters', () => {
		expect(searchHelp([page({})], 't')).toBeNull()
		expect(searchHelp([page({})], ' ti ')).toEqual([expect.objectContaining({ pageId: 'x' })])
	})

	it('lists the pages whose title matches first', () => {
		const pages = [
			page({ id: 'a', title: 'SOS', intro: [paragraph('Avec la batterie faible.')] }),
			page({ id: 'b', title: 'Batterie', description: 'Ce qui use la batterie.' }),
		]
		expect(searchHelp(pages, 'batterie')?.map((r) => r.pageId)).toEqual(['b', 'a'])
	})

	it('reads lists, notes and section titles', () => {
		const pages = [
			page({
				id: 'a',
				sections: [
					{
						title: 'Limites',
						blocks: [
							{ type: 'ul', items: [[paragraph('Rien à télécharger.')]] },
							{ type: 'note', tone: 'warning', blocks: [paragraph('Carte périmée.')] },
						],
					},
				],
			}),
		]
		expect(searchHelp(pages, 'telecharger')?.[0].sentence).toBe('Rien à télécharger.')
		expect(searchHelp(pages, 'perimee')?.[0].sentence).toBe('Carte périmée.')
		expect(searchHelp(pages, 'limites')?.[0].sentence).toBe('Limites')
	})

	it('searches the real embedded content', () => {
		const pages = orderedPages('fr', 'more')
		expect(searchHelp(pages, 'batterie')?.length).toBeGreaterThan(0)
		expect(searchHelp(pages, 'zzzz')).toEqual([])
	})

	it('folds an accented capital and a typographic apostrophe', () => {
		expect(foldForSearch('Écran')).toBe('ecran')
		expect(foldForSearch('n’est')).toBe("n'est")
	})
})
