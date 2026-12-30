import { describe, expect, it } from 'vitest'

import { leaves } from './locale-leaves'
import { enTexts as en } from './locale-texts'
import { frTexts as fr } from './locale-texts'

// App text has no em dash ("Plain writing" rule). A value that is the
// dash alone stands for "nothing" in a table cell and stays.
const EMPTY_VALUE = '—'

function valuesWithEmDash(locale: unknown): string[] {
	return leaves(locale)
		.filter(([, value]) => value !== EMPTY_VALUE && value.includes('—'))
		.map(([path]) => path)
}

describe('plain writing', () => {
	it.each([
		['fr', fr],
		['en', en],
	])('no %s value uses an em dash', (_, locale) => {
		expect(valuesWithEmDash(locale)).toEqual([])
	})

	// A plural is written with i18next's _one/_other keys, never as « objet(s) ». A
	// unit after a space, « délai (s) » for seconds, is not a plural.
	it.each([
		['fr', fr],
		['en', en],
	])('no %s value writes a plural as "(s)"', (_, locale) => {
		expect(leaves(locale).filter(([, value]) => /\p{L}\(s\)/u.test(value))).toEqual([])
	})

	it('keeps the dash alone, which means "nothing"', () => {
		expect(valuesWithEmDash({ a: '—', b: { c: 'Affectations — {{label}}' }, d: 'a-b' })).toEqual([
			'b.c',
		])
	})
})
