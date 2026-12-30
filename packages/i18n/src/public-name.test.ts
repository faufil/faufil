import { describe, expect, it } from 'vitest'

import { leaves } from './locale-leaves'
import { enTexts as en } from './locale-texts'
import { frTexts as fr } from './locale-texts'

// A person reads "Faufil", never "Navis", not even in a variable or a command name.

function valuesNamingNavis(locale: unknown): string[] {
	return leaves(locale)
		.filter(([, value]) => /navis/i.test(value))
		.map(([path]) => path)
}

describe('public name', () => {
	it.each([
		['fr', fr],
		['en', en],
	])('no %s value names Navis', (_, locale) => {
		expect(valuesNamingNavis(locale)).toEqual([])
	})

	it('catches the old name in any case', () => {
		expect(
			valuesNamingNavis({
				a: 'Navis Terrain',
				b: { c: 'un serveur navis' },
				d: 'NAVIS',
				e: 'Renseignez NAVIS_DOMAIN',
				f: 'Renseignez FAUFIL_NODE_EXPORTER_URL',
				g: 'lancez deploy/faufil',
			}),
		).toEqual(['a', 'b.c', 'd', 'e'])
	})
})
