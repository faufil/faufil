import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { OUTPUT, buildHelpContent, readIconNames } from '../scripts/field-help.mjs'
import { ICONS, type Page, build, fixture, page } from './field-help-fixture'

describe("l'aide embarquée de l'App Terrain", () => {
	it("le fichier produit n'est pas suivi par git", () => {
		expect(() => execFileSync('git', ['check-ignore', '-q', OUTPUT])).not.toThrow()
	})

	it('garde quatre sections du plan, dans les deux langues', () => {
		const content = buildHelpContent()
		for (const locale of ['fr', 'en']) {
			const sos = content[locale].find((p: Page) => p.id === 'securite/sos')
			expect(sos.sections.map((s: { kind: string }) => s.kind)).toEqual([
				'purpose',
				'field',
				'offline',
				'limits',
			])
		}
	})

	it('embarque en entier les trois pages de Démarrer', () => {
		const ids = buildHelpContent()
			.fr.filter((p: Page) => p.rubric === 'demarrer')
			.map((p: Page) => p.id)
		expect(ids).toEqual([
			'app-terrain/connexion',
			'app-terrain/suivi-position',
			'app-terrain/depannage',
		])
	})

	it('lit les icônes déclarées par help-icons.ts', () => {
		expect(readIconNames()).toContain('life-buoy')
		expect(readIconNames()).toContain('wifi-off')
	})

	it("lit le gras, les liens internes et externes, et l'italique sans style", () => {
		const [sos] = build(
			page(
				'## À quoi ça sert\n\nVoir **[Dépannage](/app-terrain/depannage)**, la [FAQ](/ressources/faq#x) et *ceci*.',
			),
			{
				'fr/app-terrain/depannage.md': page('Texte.', 'icon: wrench\ndescription: Aide.'),
				'en/app-terrain/depannage.md': page('Text.', 'icon: wrench\ndescription: Help.'),
			},
		).filter((p) => p.id === 'securite/sos')
		expect(sos.sections[0].blocks[0].spans).toEqual([
			{ text: 'Voir ' },
			{ text: 'Dépannage', bold: true, page: 'app-terrain/depannage' },
			{ text: ', la ' },
			{ text: 'FAQ', href: 'https://docs.faufil.org/ressources/faq#x' },
			{ text: ' et ceci.' },
		])
		expect(sos.related).toEqual(['app-terrain/depannage'])
	})

	it('rend les étapes, les encadrés, les cartes et les repères, et ignore les médias', () => {
		const [sos] = build(
			page(
				[
					'## Côté terrain',
					'',
					'1. **Maintenez.**\\',
					'   La suite.',
					'2. Relâchez.',
					'',
					'[Une vidéo](/videos/app-terrain/sos.mp4 "19 secondes.")',
					'',
					':::warning Attention',
					'Texte.',
					':::',
					'',
					':::reperes[Qui est prévenu]',
					'- **Tout de suite** Les responsables.',
					':::',
				].join('\n'),
			),
		)
		const types = sos.sections[0].blocks.map((block) => block.type)
		expect(types).toEqual(['ol', 'note', 'h', 'ul'])
		expect(sos.sections[0].blocks[0].items?.[0][0].spans?.[1].text).toBe('\nLa suite.')
		expect(sos.sections[0].blocks[1]).toMatchObject({ tone: 'warning', title: 'Attention' })
	})

	it('lit une page par gestes : icône et ancre retirées du titre, détails dépliés', () => {
		const [sos] = build(
			page(
				[
					'## Côté terrain',
					'',
					'::groupe[Avant de partir]',
					'',
					'### :icone[siren] Déclencher le SOS {#déclencher-le-sos}',
					'',
					'1. Maintenez le bouton.',
					'',
					'[Le bouton SOS](/img/captures/fr/terrain/sos.webp)',
					'',
					'**Exemple.** Une chute.',
					'',
					':::details',
					'',
					'#### Sans réseau {#sans-réseau}',
					'',
					'Le SOS attend le [réseau](#sans-réseau).',
					'',
					':::',
				].join('\n'),
				'icon: life-buoy\ndescription: Résumé.\ngestes: true\npastilles: [App Terrain]',
			),
		)
		const blocks = sos.sections[0].blocks
		expect(blocks.map((block) => block.type)).toEqual(['h', 'h', 'ol', 'p', 'h', 'p'])
		expect(blocks[0].spans).toEqual([{ text: 'Avant de partir' }])
		expect(blocks[1].spans).toEqual([{ text: 'Déclencher le SOS' }])
		expect(blocks[4].spans).toEqual([{ text: 'Sans réseau' }])
		expect(blocks[5].spans).toEqual([{ text: 'Le SOS attend le réseau.' }])
	})

	it('rend le code en ligne comme du texte, tel quel', () => {
		const [connexion] = build(page('## À quoi ça sert\n\nUne adresse en `https://**x**`.'))
		expect(connexion.sections[0].blocks[0].spans).toEqual([
			{ text: 'Une adresse en https://**x**.' },
		])
	})

	it("échoue sur une syntaxe qu'il ne sait pas rendre", () => {
		expect(() => build(page('## À quoi ça sert\n\n| a | b |\n| - | - |'))).toThrow(/syntaxe/)
		expect(() => build(page('## À quoi ça sert\n\nUn `code non fermé.'))).toThrow(/code/)
		expect(() => build(page('## À quoi ça sert\n\n:::inconnu\nx\n:::'))).toThrow(/inconnu/)
	})

	it('ignore une syntaxe non rendue dans une section que l’app ne garde pas', () => {
		expect(() => build(page('## Côté coordination\n\n| a | b |'))).not.toThrow()
	})

	it('échoue si icon ou description manque, ou si l’icône est inconnue', () => {
		expect(() => build(page('Texte.', 'description: Résumé.'))).toThrow(/icon/)
		expect(() => build(page('Texte.', 'icon: life-buoy'))).toThrow(/description/)
		expect(() => build(page('Texte.', 'icon: rocket\ndescription: Résumé.'))).toThrow(/inconnue/)
	})

	it('échoue sans traduction anglaise', () => {
		const sources = fixture({ 'fr/securite/sos.md': page('Texte.'), 'en/.keep': '' })
		expect(() => buildHelpContent({ sources, icons: ICONS })).toThrow(/anglaise/)
	})
})
