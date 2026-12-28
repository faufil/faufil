import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN_DIR, FR_DIR, visiblePages } from '../scripts/heading-ids'
import { frontMatterField } from '../src/page-meta'
import { SHARE_DESCRIPTION_LENGTH, shareMeta } from '../src/share-meta'

// Partagée, chaque page a un titre qu'aucune autre page de sa langue ne porte, et une
// phrase complète que l'aperçu ne coupe pas.

/** Valeur d'un champ de l'en-tête, guillemets YAML retirés. */
function field(source: string, key: string): string | undefined {
	const raw = frontMatterField(source, key)
	if (raw?.startsWith('"')) return JSON.parse(raw) as string
	if (raw?.startsWith("'")) return raw.slice(1, -1).replaceAll("''", "'")
	return raw
}

function shared(dir: string, page: string) {
	const source = readFileSync(join(dir, page), 'utf8')
	const keys = ['title', 'description', 'share_title', 'share_description']
	const frontMatter = Object.fromEntries(keys.map((key) => [key, field(source, key)]))
	return shareMeta(frontMatter, { title: field(source, 'title') ?? page })
}

describe('titre et phrase partagés', () => {
	it('prennent share_title et share_description, sinon le titre et la description', () => {
		expect(
			shareMeta(
				{
					title: 'SOS',
					description: 'Court.',
					share_title: 'Envoyer un SOS',
					share_description: 'Long.',
				},
				{ title: 'SOS' },
			),
		).toEqual({ title: 'Envoyer un SOS', description: 'Long.' })
		expect(shareMeta({ description: 'Court.', share_title: ' ' }, { title: 'SOS' })).toEqual({
			title: 'SOS',
			description: 'Court.',
		})
	})

	describe.each([
		['français', FR_DIR],
		['anglais', EN_DIR],
	])('site %s', (_, dir) => {
		const pages = visiblePages().map((page) => ({ page, ...shared(dir, page) }))
		const { min, max } = SHARE_DESCRIPTION_LENGTH

		it(`chaque page a une phrase de ${min} à ${max} caractères`, () => {
			const wrong = pages
				.filter(({ description = '' }) => description.length < min || description.length > max)
				.map(({ page, description }) => `${page} (${description?.length ?? 0}) : ${description}`)
			expect(wrong).toEqual([])
		})

		it('deux pages n’ont jamais le même titre', () => {
			const byTitle = new Map<string, string[]>()
			for (const { page, title } of pages) byTitle.set(title, [...(byTitle.get(title) ?? []), page])
			const twice = [...byTitle].filter(([, same]) => same.length > 1)
			expect(twice.map(([title, same]) => `${title} : ${same.join(', ')}`)).toEqual([])
		})
	})
})
