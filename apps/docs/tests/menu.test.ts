import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN_DIR, FR_DIR, visiblePages } from '../scripts/heading-ids'
import { ICONS } from '../src/icons/lucide'
import { frontMatterField } from '../src/page-meta'
import { SECTIONS, SECTION_PAGES } from './menu-items'
import { MENU_PAGES as menu } from './menu-pages'

// Le menu est écrit à la main : une page oubliée n'y apparaîtrait pas, et
// une page sans `icon` ni `description` n'aurait ni icône dans le menu ni texte sous son
// titre. Les deux présentations gardent leur adresse sans entrée dans le menu. Une page
// de rubrique est le lien de sa rubrique.
const PRESENTATIONS = ['app-terrain/index', 'app-coordination/index']

const pages = visiblePages().map((page) => page.replace(/\.mdx?$/, ''))
const field = (dir: string, page: string, key: string) =>
	frontMatterField(
		readFileSync(join(dir, visiblePages().find((p) => p.startsWith(`${page}.`)) ?? ''), 'utf8'),
		key,
	)

describe('menu', () => {
	it('a dix rubriques sous l’accueil', () => {
		expect(SECTIONS).toHaveLength(10)
	})

	it('contient chaque page visible, sauf les deux présentations', () => {
		const inMenu = new Set([...menu.map((item) => item.id), ...SECTION_PAGES])
		expect(pages.filter((page) => !inMenu.has(page) && !PRESENTATIONS.includes(page))).toEqual([])
		expect(PRESENTATIONS.filter((page) => inMenu.has(page))).toEqual([])
	})

	it('ne cite pas deux fois la même page', () => {
		const ids = menu.map((item) => item.id)
		expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
	})

	// Les notes complètes, en anglais, gardent leur adresse hors du menu ; « Nouveautés » y mène.
	it('donne une icône à chaque entrée et montre « Nouveautés » sans les notes complètes', () => {
		expect(menu.filter((item) => !item.customProps?.icon).map((item) => item.id)).toEqual([])
		expect(menu.map((item) => item.id)).toContain('ressources/nouveautes')
		expect(menu.map((item) => item.id)).not.toContain('ressources/notes-de-version')
	})
})

describe('en-tête des pages', () => {
	it.each(pages)('%s a une icône connue et une description, en français et en anglais', (page) => {
		const icon = field(FR_DIR, page, 'icon')
		expect(icon && ICONS[icon] ? icon : `icône inconnue : ${icon}`).toBe(icon)
		expect(field(FR_DIR, page, 'description')).toBeTruthy()
		expect(field(EN_DIR, page, 'icon')).toBe(icon)
		expect(field(EN_DIR, page, 'description')).toBeTruthy()
	})
})
