import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN_DIR, FR_DIR } from '../scripts/heading-ids'
import { frontMatterField, pageFile } from '../src/page-meta'
import { FEATURE_DIRS } from '../src/page-plans'
import { SECTIONS as sections } from './menu-items'

// Pages de rubrique : un bloc par page pour les cinq de fonctions, des cartes pour les autres,
// sauf « Votre serveur », menant à l'accueil du guide, qui liste ses pages (« Le parcours »).
const LISTS_PAGES = /<SectionPages \/>|^## (Le parcours|The path)/m

/** L'adresse d'une page : son `slug`, sinon son id. */
function pathOf(id: string): string {
	const file = pageFile(id)
	const slug = file ? frontMatterField(readFileSync(file, 'utf8'), 'slug') : undefined
	return slug ?? `/${id}`
}

const pageSource = (dir: string, id: string) => readFileSync(join(dir, `${id}.md`), 'utf8')

describe('pages de rubrique', () => {
	it.each(sections.map((s) => [s.label, s] as const))('%s a sa page', (_label, section) => {
		expect(section.link?.id).toMatch(/^rubriques\/|^auto-hebergement\/index$/)
	})

	const features = sections.filter((s) => {
		const slug = pathOf(s.link?.id ?? '').slice(1)
		return (FEATURE_DIRS as readonly string[]).includes(slug)
	})

	it('les cinq rubriques de fonctions sont reconnues', () => {
		expect(features).toHaveLength(5)
	})

	it.each(features.map((s) => [s.label, s] as const))(
		'%s a un bloc par page, en français et en anglais',
		(_label, section) => {
			const expected = (section.items ?? []).map(
				(item) => `<DocBlock page="${pathOf(item.id ?? '')}">`,
			)
			for (const dir of [FR_DIR, EN_DIR]) {
				const blocks = pageSource(dir, section.link?.id ?? '').match(/<DocBlock page="[^"]+">/g)
				expect(blocks).toEqual(expected)
			}
		},
	)

	it.each(sections.filter((s) => !features.includes(s)).map((s) => [s.label, s] as const))(
		'%s montre ses pages en cartes',
		(_label, section) => {
			for (const dir of [FR_DIR, EN_DIR]) {
				expect(pageSource(dir, section.link?.id ?? '')).toMatch(LISTS_PAGES)
			}
		},
	)

	it('l’accueil montre les cinq rubriques de fonctions', () => {
		const paths = features.map((s) => `'${pathOf(s.link?.id ?? '')}'`).join(', ')
		for (const dir of [FR_DIR, EN_DIR]) {
			expect(pageSource(dir, 'intro')).toContain(`<HomeSections sections={[${paths}]} />`)
		}
	})
})
