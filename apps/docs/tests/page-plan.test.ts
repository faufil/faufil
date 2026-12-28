import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { appPageProblems, FEATURE_DIRS, isAppPage, planProblems } from './page-plan'

const DOCS = join(__dirname, '..', 'docs')

function pages(): { path: string; source: string }[] {
	const out: { path: string; source: string }[] = []
	for (const dir of FEATURE_DIRS) {
		if (!existsSync(join(DOCS, dir))) continue
		for (const name of readdirSync(join(DOCS, dir)).filter((n) => /\.mdx?$/.test(n))) {
			out.push({ path: `${dir}/${name}`, source: readFileSync(join(DOCS, dir, name), 'utf8') })
		}
	}
	return out
}

describe('plan de page', () => {
	it('refuse un titre de niveau 2 hors du plan, dont l’ancien « Côté PC »', () => {
		expect(planProblems('# T\n\n## À quoi ça sert\n\n## Cas d’usage\n')).toEqual(['titre hors plan : « Cas d’usage »'])
		expect(planProblems('## Activer\n\n## Côté PC\n')).toEqual(['titre hors plan : « Côté PC »'])
	})

	it('refuse des titres du plan dans le désordre', () => {
		expect(planProblems('# T\n\n## Sans réseau\n\n## Activer\n')).toEqual(['titre dans le désordre : « Activer »'])
	})

	it('accepte un plan complet ou partiel, et ignore les blocs de code', () => {
		expect(planProblems('## Activer\n\n## Côté coordination\n\n```\n## Autre\n```\n')).toEqual([])
	})

	it('chaque page des cinq rubriques suit le plan', () => {
		for (const { path, source } of pages()) {
			expect({ path, problems: planProblems(source) }).toEqual({ path, problems: [] })
		}
	})
})

describe('pages livrées dans l’App Terrain (app: true)', () => {
	const page = (terrain: string, extra = '') =>
		`---\napp: true\n---\n# T\n\n${extra}## Côté terrain\n\n${terrain}\n\n## Sans réseau\n\ntexte\n`

	it('refuse un tableau sous « Côté terrain », pas ailleurs', () => {
		expect(appPageProblems(page('| a | b |\n| - | - |'))).toHaveLength(2)
		expect(appPageProblems(page('texte', '## Côté coordination\n\n| a | b |\n\n'))).toEqual([])
	})

	it('refuse du JSX et un import', () => {
		expect(appPageProblems(page('<Tabs>'))).toHaveLength(1)
		expect(appPageProblems(page('texte', "import Tabs from '@theme/Tabs'\n\n"))).toHaveLength(1)
	})

	it('accepte du Markdown simple et du code entre accents graves', () => {
		expect(appPageProblems(page('Utilisez `<code>` et **gras**.'))).toEqual([])
	})

	it('les pages app: true sont du Markdown simple', () => {
		const apps = pages().filter((p) => isAppPage(p.source))
		expect(apps.map((p) => p.path)).toContain('securite/sos.md')
		for (const { path, source } of apps) {
			expect({ path, problems: appPageProblems(source) }).toEqual({ path, problems: [] })
		}
	})
})
