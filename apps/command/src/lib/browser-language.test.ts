import { afterEach, describe, expect, it } from 'vitest'

import { getBrowserLanguageCandidates } from './browser-language'

describe('getBrowserLanguageCandidates', () => {
	const originalLanguages = navigator.languages
	const originalLanguage = navigator.language

	afterEach(() => {
		Object.defineProperty(navigator, 'languages', { value: originalLanguages, configurable: true })
		Object.defineProperty(navigator, 'language', { value: originalLanguage, configurable: true })
	})

	it("prefers navigator.languages' ordered list when present", () => {
		Object.defineProperty(navigator, 'languages', {
			value: ['de-DE', 'en-US'],
			configurable: true,
		})

		expect(getBrowserLanguageCandidates()).toEqual(['de-DE', 'en-US'])
	})

	it('falls back to the single navigator.language when navigator.languages is empty', () => {
		Object.defineProperty(navigator, 'languages', { value: [], configurable: true })
		Object.defineProperty(navigator, 'language', { value: 'fr-FR', configurable: true })

		expect(getBrowserLanguageCandidates()).toEqual(['fr-FR'])
	})

	it('returns an empty list when neither is available', () => {
		Object.defineProperty(navigator, 'languages', { value: undefined, configurable: true })
		Object.defineProperty(navigator, 'language', { value: '', configurable: true })

		expect(getBrowserLanguageCandidates()).toEqual([])
	})
})
