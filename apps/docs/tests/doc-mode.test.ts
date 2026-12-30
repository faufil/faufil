import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FR_DIR, visiblePages } from '../scripts/heading-ids'
import {
	DOC_MODE_ATTRIBUTE,
	DOC_MODE_HEAD_SCRIPT,
	DOC_MODE_KEY,
	cloudNeighbours,
	isSelfHostedPage,
} from '../src/doc-mode'
import { frontMatterField } from '../src/page-meta'
import { parsePastilles } from '../src/pastilles'
import { type Item, MAIN } from './menu-items'

// Le choix « Cloud | Auto-hébergement » de la doc : le script posé avant l'affichage, le menu et
// les pages précédente et suivante.

/** Le script de `<head>`, lancé avec un `localStorage` donné ; rend l'attribut posé sur `<html>`. */
function runHeadScript(storage: { getItem: (key: string) => string | null }): string | undefined {
	const attributes: Record<string, string> = {}
	const document = {
		documentElement: {
			setAttribute: (name: string, value: string) => {
				attributes[name] = value
			},
		},
	}
	new Function('localStorage', 'document', DOC_MODE_HEAD_SCRIPT)(storage, document)
	return attributes[DOC_MODE_ATTRIBUTE]
}

describe('script de <head>', () => {
	it('part en Cloud à la première visite', () => {
		expect(runHeadScript({ getItem: () => null })).toBe('cloud')
	})

	it('reprend le choix gardé', () => {
		expect(runHeadScript({ getItem: (key) => (key === DOC_MODE_KEY ? 'self' : null) })).toBe('self')
	})

	it('ignore une valeur inconnue', () => {
		expect(runHeadScript({ getItem: () => 'autre' })).toBe('cloud')
	})

	it('reste en Cloud, sans erreur, quand le navigateur refuse localStorage', () => {
		const refused = {
			getItem: () => {
				throw new Error('SecurityError')
			},
		}
		expect(runHeadScript(refused)).toBe('cloud')
	})
})

describe('pages précédente et suivante en Cloud', () => {
	const menu = ['utilisation', 'srv/index', 'srv/installation', 'sos', 'solo']
	const self = (page: string) => page.startsWith('srv/')
	const at = (page: string) => (p: string) => p === page

	it('sautent les pages d’auto-hébergement', () => {
		expect(cloudNeighbours(menu, at('sos'), self)).toEqual({
			previous: 'utilisation',
			next: 'solo',
		})
		expect(cloudNeighbours(menu, at('utilisation'), self)).toEqual({
			previous: undefined,
			next: 'sos',
		})
	})

	it('suivent le menu sur une page d’auto-hébergement ou hors du menu', () => {
		expect(cloudNeighbours(menu, at('srv/installation'), self)).toBeUndefined()
		expect(cloudNeighbours(menu, at('ailleurs'), self)).toBeUndefined()
	})
})

/** Les ids de pages d'une rubrique du menu : son lien, puis ses pages. */
const pagesOf = (item: Item): string[] => [
	...(item.link?.id ? [item.link.id] : []),
	...(item.items ?? []).flatMap((child) =>
		child.type === 'category' ? pagesOf(child) : (child.id ?? []),
	),
]

const selfHostedPages = visiblePages()
	.filter((file) => {
		const value = frontMatterField(readFileSync(join(FR_DIR, file), 'utf8'), 'pastilles')
		const list = value
			?.replace(/^\[|\]$/g, '')
			.split(',')
			.map((v) => v.trim())
		return isSelfHostedPage(parsePastilles(list, file))
	})
	.map((file) => file.replace(/\.mdx?$/, ''))

describe('menu', () => {
	const server = MAIN.find((item) => item.label === 'Votre serveur') as Item & {
		className?: string
	}

	it('range « Votre serveur » juste après « Démarrer », masquée en Cloud', () => {
		const labels = MAIN.map((item) => item.label)
		expect(labels.indexOf('Votre serveur')).toBe(labels.indexOf('Démarrer') + 1)
		expect(server.className).toBe('doc-mode-hide-cloud')
	})

	it('donne à « Votre serveur » le guide, puis « Administration d’instance »', () => {
		const pages = pagesOf(server)
		expect(pages[0]).toBe('auto-hebergement/index')
		expect(pages.at(-1)).toBe('app-coordination/administration-instance')
	})

	it('met dans « Votre serveur » chaque page à la pastille « Auto-hébergement », et elles seules', () => {
		expect(selfHostedPages.length).toBeGreaterThan(0)
		expect([...pagesOf(server)].sort()).toEqual([...selfHostedPages].sort())
	})

	it('ne garde aucune page d’auto-hébergement ailleurs dans le menu', () => {
		const elsewhere = MAIN.filter((item) => item !== server).flatMap((item) =>
			item.type === 'category' ? pagesOf(item) : (item.id ?? []),
		)
		expect(elsewhere.filter((id) => selfHostedPages.includes(id))).toEqual([])
	})
})
