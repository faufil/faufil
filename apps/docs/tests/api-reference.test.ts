import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PAGE_FILES, readOpenApi, renderReference } from '../scripts/api-reference'

// La Référence de l'API ne peut pas être en retard sur apps/api/openapi.json.

describe('Référence de l’API', () => {
	it.each(['fr', 'en'] as const)('la page %s suit openapi.json', (locale) => {
		expect(
			readFileSync(PAGE_FILES[locale], 'utf8'),
			'en retard : lancer `node scripts/api-reference.ts` depuis apps/docs, puis committer',
		).toBe(renderReference(readOpenApi(), locale))
	})

	it('cite chaque route de openapi.json', () => {
		const page = readFileSync(PAGE_FILES.fr, 'utf8')
		for (const [path, item] of Object.entries(readOpenApi().paths)) {
			for (const method of Object.keys(item)) {
				expect(page).toContain(`### \`${method.toUpperCase()} ${path}\``)
			}
		}
	})

	it('refuse un résumé sans traduction', () => {
		const document = {
			paths: { '/me': { get: { summary: 'Something new.', tags: ['account'], responses: {} } } },
		}
		expect(() => renderReference(document, 'fr')).toThrow(/traduire « Something new\. »/)
		expect(renderReference(document, 'en')).toContain('Something new.')
	})
})
