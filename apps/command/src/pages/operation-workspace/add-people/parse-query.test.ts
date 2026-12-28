import { describe, expect, it } from 'vitest'

import { MAX_ADDRESSES, normalizePastedText, parseQuery } from './parse-query'

describe('parseQuery', () => {
	it('is empty for blank text', () => {
		expect(parseQuery('   ')).toEqual({ mode: 'empty' })
	})

	it('searches a name when there is no @', () => {
		expect(parseQuery(' Nora ')).toEqual({ mode: 'name', text: 'Nora' })
	})

	it('splits on spaces, commas, semicolons and line breaks', () => {
		const result = parseQuery('a@x.org b@x.org,c@x.org;d@x.org\ne@x.org')
		expect(result.mode === 'addresses' && result.entries.map((entry) => entry.email)).toEqual([
			'a@x.org',
			'b@x.org',
			'c@x.org',
			'd@x.org',
			'e@x.org',
		])
	})

	it('accepts Name <address> and drops duplicates', () => {
		const result = parseQuery('Nora Sadi <Nora@X.org>, nora@x.org')
		expect(result).toMatchObject({ mode: 'addresses', entries: [{ email: 'nora@x.org' }] })
	})

	it('strips case, spaces, mailto: and a final dot before comparing', () => {
		const result = parseQuery('mailto:Alex@Example.org.')
		expect(result).toMatchObject({
			mode: 'addresses',
			entries: [{ email: 'alex@example.org', valid: true }],
		})
	})

	it('keeps an incorrect address in the middle of a list, the others stay usable', () => {
		const result = parseQuery('a@x.org, paul.drevet@, b@x.org')
		expect(result.mode === 'addresses' && result.entries).toEqual([
			{ email: 'a@x.org', valid: true },
			{ email: 'paul.drevet@', valid: false },
			{ email: 'b@x.org', valid: true },
		])
	})

	it('counts the pasted items that carry no address', () => {
		const result = parseQuery('Nora Sadi, a@x.org; Paul')
		expect(result).toMatchObject({ mode: 'addresses', ignoredCount: 2 })
	})

	it(`flags more than ${MAX_ADDRESSES} addresses`, () => {
		const many = Array.from({ length: MAX_ADDRESSES + 1 }, (_, index) => `p${index}@x.org`)
		expect(parseQuery(many.join(' '))).toMatchObject({ tooMany: true })
		expect(parseQuery(many.slice(1).join(' '))).toMatchObject({ tooMany: false })
	})
})

describe('normalizePastedText', () => {
	it('turns line breaks and tabs from a spreadsheet into commas', () => {
		const pasted = 'a@x.org\r\nb@x.org\tc@x.org\n'
		const result = parseQuery(normalizePastedText(pasted))
		expect(result.mode === 'addresses' && result.entries).toHaveLength(3)
		expect(normalizePastedText(pasted)).toBe('a@x.org, b@x.org, c@x.org')
	})
})
