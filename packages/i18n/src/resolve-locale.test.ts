import { describe, expect, it } from 'vitest'

import { resolveInitialLocale } from './resolve-locale'

describe('resolveInitialLocale', () => {
	it('resolves a regional English tag to the base locale', () => {
		expect(resolveInitialLocale(['en-GB'])).toBe('en')
		expect(resolveInitialLocale(['en-US'])).toBe('en')
	})

	it('resolves a regional French tag to the base locale', () => {
		expect(resolveInitialLocale(['fr-CA'])).toBe('fr')
	})

	it('resolves an underscore-separated tag the same way as a hyphenated one', () => {
		expect(resolveInitialLocale(['en_US'])).toBe('en')
	})

	it('falls back to French for a language Faufil does not ship', () => {
		expect(resolveInitialLocale(['de'])).toBe('fr')
		expect(resolveInitialLocale(['es-ES'])).toBe('fr')
	})

	it('falls back to French for an empty or missing candidate list', () => {
		expect(resolveInitialLocale([])).toBe('fr')
		expect(resolveInitialLocale(undefined)).toBe('fr')
		expect(resolveInitialLocale(null)).toBe('fr')
	})

	it('picks the first shipped locale among several candidates, ignoring earlier unshipped ones', () => {
		expect(resolveInitialLocale(['de-DE', 'en-US', 'fr-FR'])).toBe('en')
	})

	it('ignores blank entries in the candidate list', () => {
		expect(resolveInitialLocale([undefined, null, '', 'en'])).toBe('en')
	})
})
