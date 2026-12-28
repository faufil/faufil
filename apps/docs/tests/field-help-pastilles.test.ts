import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SOURCES, buildHelpContent } from '../scripts/field-help.mjs'
import { ICONS, type Page, build, fixture, page } from './field-help-fixture'

describe("la pastille « Auto-hébergement » dans l'aide de l'App Terrain", () => {
	const limit = [
		'## Limites et problèmes fréquents',
		'',
		"- **Rien ne sonne quand l'app est fermée.**",
		'  :pastille[Auto-hébergement]{#sur-une-instance-auto-hébergée-rien-ne-sonne}',
		'  L’e-mail reste le recours.',
	].join('\n')

	it('écrit « Auto-hébergement : » dans le gras de tête d’une limite', () => {
		const [sos] = build(page(limit))
		const [item] = sos.sections[0].blocks[0].items ?? []
		expect(item[0].spans).toEqual([
			{ text: "Auto-hébergement : Rien ne sonne quand l'app est fermée.", bold: true },
			{ text: ' L’e-mail reste le recours.' },
		])
	})

	it('écrit « Self-hosted: » en anglais', () => {
		const sources = fixture({
			'fr/securite/sos.md': page(limit),
			'en/securite/sos.md': page(
				limit.replace('Limites et problèmes fréquents', 'Limits and common problems'),
			),
		})
		const [sos] = buildHelpContent({ sources, icons: ICONS }).en
		expect(sos.sections[0].blocks[0].items[0][0].spans[0].text).toMatch(/^Self-hosted: Rien/)
	})

	it('met le nom devant un paragraphe et un titre de section', () => {
		const sources = fixture({
			'fr/app-terrain/connexion.md': page(
				'## Choisir le serveur :pastille[Auto-hébergement]\n\n:pastille[Auto-hébergement] Une box.',
			),
			'en/app-terrain/connexion.md': page('## Choose the server\n\nA box.'),
		})
		const [connexion] = buildHelpContent({ sources, icons: ICONS }).fr
		expect(connexion.sections[0].title).toBe('Auto-hébergement : Choisir le serveur')
		expect(connexion.sections[0].blocks[0].spans).toEqual([{ text: 'Auto-hébergement : Une box.' }])
	})

	it('échoue sur une pastille inconnue', () => {
		expect(() => build(page('## À quoi ça sert\n\n:pastille[Hébergé] Texte.'))).toThrow(
			/pastille inconnue/,
		)
	})

	it('chaque pastille des vraies pages garde son nom dans l’aide, dans les deux langues', () => {
		const content = buildHelpContent()
		for (const [locale, label] of [
			['fr', 'Auto-hébergement : '],
			['en', 'Self-hosted: '],
		] as const) {
			const written = content[locale].reduce((count: number, help: Page) => {
				const source = readFileSync(join(SOURCES[locale], `${help.id}.md`), 'utf8')
				return count + (source.match(/:pastille\[Auto-hébergement\]/g) ?? []).length
			}, 0)
			const shown = JSON.stringify(content[locale]).split(label).length - 1
			expect(written).toBeGreaterThan(0)
			expect(shown).toBe(written)
		}
	})
})
