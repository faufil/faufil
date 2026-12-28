import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { IndexDoc } from '../src/search/page-results'
import { DOCS_ROOT } from './served-urls'

// Les extraits de recherche d'un bloc marqué Auto-hébergement commencent par la pastille
// et le séparateur de la langue. Sur l'index construit : sans `build/`, ces tests sont sautés.

const indexFile = (locale: 'fr' | 'en') =>
	join(DOCS_ROOT, 'build', locale === 'en' ? 'en' : '', 'search-index.json')

const hasBuild = () => existsSync(indexFile('fr')) && existsSync(indexFile('en'))

function texts(locale: 'fr' | 'en'): string[] {
	const json = JSON.parse(readFileSync(indexFile(locale), 'utf8')) as { documents: IndexDoc[] }[]
	return json.flatMap(({ documents }) => documents.map((d) => d.t))
}

describe.skipIf(!hasBuild())('pastille dans l’index de recherche', () => {
	it.each([
		['fr', 'Auto-hébergement : ', 'Auto-hébergement: '],
		['en', 'Self-hosted: ', 'Self-hosted : '],
	] as const)('%s : les extraits commencent par « %s »', (locale, prefix, wrong) => {
		const all = texts(locale)
		expect(all.filter((t) => t.startsWith(prefix)).length).toBeGreaterThan(0)
		expect(all.filter((t) => t.includes(wrong))).toEqual([])
	})
})
