import { describe, expect, it } from 'vitest'

import { leaves } from './locale-leaves'
import en from './locales/en.json'
import fr from './locales/fr.json'

// A person reads "Faufil", never "Navis". Only real technical
// names a person may have to type keep the old name: `NAVIS_*` variables and the
// `deploy/navis` command.
const TECHNICAL_NAME = /NAVIS_[A-Z0-9_]+|deploy\/navis/g

function valuesNamingNavis(locale: unknown): string[] {
	return leaves(locale)
		.filter(([, value]) => /navis/i.test(value.replace(TECHNICAL_NAME, '')))
		.map(([path]) => path)
}

describe('public name', () => {
	it.each([
		['fr', fr],
		['en', en],
	])('no %s value names Navis', (_, locale) => {
		expect(valuesNamingNavis(locale)).toEqual([])
	})

	it('catches the old name in any case, but not the technical names', () => {
		expect(
			valuesNamingNavis({
				a: 'Navis Terrain',
				b: { c: 'un serveur navis' },
				d: 'NAVIS',
				e: 'Renseignez NAVIS_NODE_EXPORTER_URL',
				f: 'lancez deploy/navis',
			}),
		).toEqual(['a', 'b.c', 'd'])
	})
})
