import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { resolveAppLanguage } from './resolve-app-language'

beforeEach(() => {
	window.localStorage.clear()
})

describe('resolveAppLanguage', () => {
	const originalLanguages = navigator.languages
	const originalLanguage = navigator.language

	afterEach(() => {
		Object.defineProperty(navigator, 'languages', { value: originalLanguages, configurable: true })
		Object.defineProperty(navigator, 'language', { value: originalLanguage, configurable: true })
	})

	it('prefers the stored preference over the browser language', () => {
		window.localStorage.setItem('faufil-language', 'en')
		Object.defineProperty(navigator, 'languages', { value: ['fr-FR'], configurable: true })

		expect(resolveAppLanguage()).toBe('en')
	})

	it('falls back to the browser language when nothing has been stored yet', () => {
		Object.defineProperty(navigator, 'languages', { value: ['en-US'], configurable: true })

		expect(resolveAppLanguage()).toBe('en')
	})

	it('falls back to French when neither a preference nor a shipped browser language exists', () => {
		Object.defineProperty(navigator, 'languages', { value: ['de-DE'], configurable: true })

		expect(resolveAppLanguage()).toBe('fr')
	})
})
