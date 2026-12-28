import { describe, expect, it } from 'vitest'
import { CALLING_COUNTRIES, callingCountryOptions, toE164 } from './phone-number'

describe('toE164', () => {
	it.each([
		['FR', '06 12 34 56 78', '+33612345678'],
		['FR', '06.12.34.56.78', '+33612345678'],
		['FR', '612345678', '+33612345678'],
		['BE', '0470 12 34 56', '+32470123456'],
		['CH', '079 123 45 67', '+41791234567'],
		['GB', '07700 900123', '+447700900123'],
		['DE', '0151 23456789', '+4915123456789'],
		['US', '(415) 555-2671', '+14155552671'],
		['IT', '06 1234 5678', '+390612345678'],
		['IT', '312 345 6789', '+393123456789'],
		['CI', '07 07 12 34 56', '+2250707123456'],
		['RE', '0692 12 34 56', '+262692123456'],
		['FR', '+41 79 123 45 67', '+41791234567'],
		['FR', '0041 79 123 45 67', '+41791234567'],
		['FR', '+33 (0)6 12 34 56 78', '+33612345678'],
		['GB', '+44 (0) 7700 900123', '+447700900123'],
	])('%s %s gives %s', (country, input, e164) => {
		expect(toE164(country, input)).toEqual({ ok: true, e164 })
	})

	it.each([
		['FR', '', 'empty'],
		['FR', '06 12 34 56 7a', 'invalidCharacters'],
		['FR', '06 12 34 56', 'tooShort'],
		['FR', '06 12 34 56 78 9', 'tooLong'],
		['US', '555 2671', 'tooShort'],
		['DE', '123', 'tooShort'],
		['DE', '0151 2345 6789 0123', 'tooLong'],
		['ZZ', '0612345678', 'unknownCountry'],
		['FR', '+999 1234', 'unknownCountry'],
	])('%s %j is refused: %s', (country, input, reason) => {
		expect(toE164(country, input)).toEqual({ ok: false, reason })
	})
})

describe('calling countries', () => {
	it('has every country once, with a calling code', () => {
		const countries = CALLING_COUNTRIES.map((c) => c.country)
		expect(new Set(countries).size).toBe(countries.length)
		expect(countries.length).toBeGreaterThan(230)
		expect(
			CALLING_COUNTRIES.every(
				(c) => /^[A-Z]{2}$/.test(c.country) && /^[1-9]\d{0,2}$/.test(c.callingCode),
			),
		).toBe(true)
	})

	it('has prefix-free calling codes, so an international number finds its country', () => {
		const codes = [...new Set(CALLING_COUNTRIES.map((c) => c.callingCode))]
		for (const code of codes) {
			expect(
				codes.filter((other) => other !== code && other.startsWith(code)),
				code,
			).toEqual([])
		}
	})

	it('names and sorts the countries in the given language', () => {
		const fr = callingCountryOptions('fr')
		expect(fr.find((c) => c.country === 'DE')?.name).toBe('Allemagne')
		expect(fr[0]?.name).toBe('Afghanistan')
		expect(callingCountryOptions('en').find((c) => c.country === 'DE')?.name).toBe('Germany')
	})
})
