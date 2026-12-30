import { existsSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN_DIR, FR_DIR, visiblePages } from '../scripts/heading-ids'
import { anchorPlaces } from './gesture-anchors'
import RECORDED from './gesture-anchors.json'
import { isGesturePage } from './gesture-pages'

// Les ancres des pages par gestes, relevées dans `gesture-anchors.json` avec l'onglet et le
// bloc où elles mènent.
describe('pages par gestes, ancres', () => {
	const files = visiblePages()
		.flatMap((page) => [join(FR_DIR, page), join(EN_DIR, page)])
		.filter((path) => existsSync(path))
		.map((path) => ({ path, source: readFileSync(path, 'utf8') }))
		.filter(({ source }) => isGesturePage(source))

	// Des pages, des vidéos et l'App Coordination renvoient à ces ancres : chacune doit encore
	// exister, dans le même onglet et la même carte (ou le même problème). Une ancre nouvelle
	// s'ajoute au relevé, une ancre déplacée exprès s'y corrige.
	it.each(Object.entries(RECORDED as Record<string, Record<string, string>>))(
		'%s garde ses ancres, au même onglet et au même bloc',
		(page, recorded) => {
			const [lang, ...rest] = page.split('/')
			const source = readFileSync(join(lang === 'en' ? EN_DIR : FR_DIR, ...rest), 'utf8')
			const places = anchorPlaces(source, page)
			const moved = Object.entries(recorded)
				.filter(([id, where]) => places[id] !== where)
				.map(([id, where]) => `${id} : attendu « ${where} », trouvé « ${places[id] ?? 'rien'} »`)
			expect(moved).toEqual([])
		},
	)

	it('relève les ancres de toutes les pages par gestes', () => {
		const pages = files.map(({ path }) => relative(join(FR_DIR, '..'), path))
		const recorded = Object.keys(RECORDED).map((page) =>
			page.startsWith('en/')
				? `i18n/en/docusaurus-plugin-content-docs/current/${page.slice(3)}`
				: `docs/${page.slice(3)}`,
		)
		expect(recorded.sort()).toEqual(pages.sort())
	})
})
