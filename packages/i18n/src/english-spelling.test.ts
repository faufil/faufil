import { describe, expect, it } from 'vitest'

import { leaves } from './locale-leaves'
import { enTexts as en } from './locale-texts'

// English text uses one spelling, "organization" and "center".
// Keys are not checked, only the values a person reads.
const BRITISH_SPELLING = /\b(organis(e|es|ed|ing|ation|ations)|centres?)\b/i

function valuesWithBritishSpelling(locale: unknown): string[] {
	return leaves(locale)
		.filter(([, value]) => BRITISH_SPELLING.test(value))
		.map(([path]) => path)
}

describe('English spelling', () => {
	it('no en value says organisation or centre', () => {
		expect(valuesWithBritishSpelling(en)).toEqual([])
	})

	it('checks values in any case, not keys', () => {
		expect(
			valuesWithBritishSpelling({
				organisation: 'Team',
				a: { b: 'Join your Organisations' },
				c: 'Place the centre',
				d: 'Center on the map',
			}),
		).toEqual(['a.b', 'c'])
	})
})
