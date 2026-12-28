import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
	EN_DIR,
	FR_DIR,
	parityProblems,
	slug,
	visiblePages,
	withFrenchIds,
} from '../scripts/heading-ids'
import { FEATURE_DIRS, PLAN_EN, appPageProblems, isAppPage, planProblems } from './page-plan'

// Le site est publié en français et en anglais : une page visible sans sa
// traduction, ou une traduction qui n'a plus les mêmes titres, fait échouer le test.

const read = (dir: string, page: string) => readFileSync(join(dir, page), 'utf8')

describe('ancres des titres', () => {
	it('suit la règle de Docusaurus : accents gardés, apostrophes et guillemets retirés', () => {
		expect(slug('Côté terrain')).toBe('côté-terrain')
		expect(slug("Sortir de l'opération")).toBe('sortir-de-lopération')
		expect(slug('Catalogues d’Organisation (modèles)')).toBe('catalogues-dorganisation-modèles')
		expect(slug('Le champ `name` et **gras**')).toBe('le-champ-name-et-gras')
		expect(slug('Choisir le serveur :pastille[Auto-hébergement]')).toBe('choisir-le-serveur')
	})

	it('pose sur chaque titre anglais l’ancre du titre français, doublons compris', () => {
		const fr = '# T\n\n## Activer\n\n### Exemple\n\n## Côté terrain\n\n### Exemple\n'
		const en = '# T\n\n## Turn it on\n\n### Example\n\n## Field side\n\n### Example\n'
		expect(withFrenchIds(fr, en)).toBe(
			'# T\n\n## Turn it on {#activer}\n\n### Example {#exemple}\n\n## Field side {#côté-terrain}\n\n### Example {#exemple-1}\n',
		)
	})
})

describe('parité entre une page et sa traduction', () => {
	const fr = '## Activer\n\n### Depuis la carte\n\n## Sans réseau\n'

	it('accepte les mêmes titres avec les ancres françaises', () => {
		expect(
			parityProblems(
				fr,
				'## Turn it on {#activer}\n\n### From the map {#depuis-la-carte}\n\n## Without a network {#sans-réseau}\n',
			),
		).toEqual([])
	})

	it('refuse un titre anglais en moins, ou au mauvais niveau', () => {
		expect(
			parityProblems(fr, '## Turn it on {#activer}\n\n## Without a network {#sans-réseau}\n'),
		).toEqual(['titres différents : FR 2,3,2, EN 2,2'])
		expect(
			parityProblems(fr, '## A {#activer}\n\n## B {#depuis-la-carte}\n\n## C {#sans-réseau}\n'),
		).toHaveLength(1)
	})

	it('refuse un titre sans l’ancre de son titre français', () => {
		expect(parityProblems('## Activer\n', '## Turn it on\n')).toEqual([
			'« Turn it on » doit porter {#activer}',
		])
	})

	it('ignore les titres des blocs de code', () => {
		expect(
			parityProblems('## Activer\n\n```\n## code\n```\n', '## Turn it on {#activer}\n\n```\n```\n'),
		).toEqual([])
	})
})

describe('site anglais', () => {
	const pages = visiblePages()

	it('liste les pages visibles, sans les dossiers masqués ni les notes de version', () => {
		expect(pages).toContain('securite/sos.md')
		expect(pages.some((p) => p.startsWith('_') || p.endsWith('notes-de-version.md'))).toBe(false)
	})

	it('chaque page visible a sa version anglaise', () => {
		expect(pages.filter((page) => !existsSync(join(EN_DIR, page)))).toEqual([])
	})

	it('chaque version anglaise a les titres et les ancres de la page française', () => {
		for (const page of pages.filter((p) => existsSync(join(EN_DIR, p)))) {
			expect({ page, problems: parityProblems(read(FR_DIR, page), read(EN_DIR, page)) }).toEqual({
				page,
				problems: [],
			})
		}
	})

	it('les pages des cinq rubriques suivent le plan, en anglais aussi', () => {
		const feature = pages.filter((p) =>
			(FEATURE_DIRS as readonly string[]).includes(p.split('/')[0]),
		)
		for (const page of feature.filter((p) => existsSync(join(EN_DIR, p)))) {
			const source = read(EN_DIR, page)
			const problems = [
				...planProblems(source, PLAN_EN),
				...(isAppPage(source) ? appPageProblems(source, PLAN_EN) : []),
			]
			expect({ page, problems }).toEqual({ page, problems: [] })
		}
	})
})
