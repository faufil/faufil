import { describe, expect, it } from 'vitest'

import { leaves } from './locale-leaves'
import { enTexts as en } from './locale-texts'

// English text says "Asset", never the French "Moyen" (docs/naming-en.md §2.4).
// Keys may keep the French word; only the values a person reads are checked.
function valuesNamingMoyen(locale: unknown): string[] {
	return leaves(locale)
		.filter(([, value]) => /moyen/i.test(value))
		.map(([path]) => path)
}

describe('English asset name', () => {
	it('no en value says Moyen', () => {
		expect(valuesNamingMoyen(en)).toEqual([])
	})

	it('checks values in any case, not keys', () => {
		expect(valuesNamingMoyen({ noMoyen: 'None', a: { b: '3 moyens' }, c: 'Moyen' })).toEqual([
			'a.b',
			'c',
		])
	})
})
