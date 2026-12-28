import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { resolveAppLanguage } from './resolve-app-language'

describe('resolveAppLanguage with a ?lang= link', () => {
	const originalLanguages = navigator.languages

	beforeEach(() => {
		window.localStorage.clear()
	})

	afterEach(() => {
		Object.defineProperty(navigator, 'languages', { value: originalLanguages, configurable: true })
		window.history.replaceState(null, '', '/')
	})

	it('opens in the language of the link when nothing has been stored yet', () => {
		Object.defineProperty(navigator, 'languages', { value: ['fr-FR'], configurable: true })
		window.history.replaceState(null, '', '/org-invite/abc?lang=en')

		expect(resolveAppLanguage()).toBe('en')
	})

	it('keeps a language already chosen in the app over the link', () => {
		window.localStorage.setItem('faufil-language', 'fr')
		window.history.replaceState(null, '', '/org-invite/abc?lang=en')

		expect(resolveAppLanguage()).toBe('fr')
	})

	it('ignores an unknown language on the link', () => {
		Object.defineProperty(navigator, 'languages', { value: ['en-US'], configurable: true })
		window.history.replaceState(null, '', '/org-invite/abc?lang=de')

		expect(resolveAppLanguage()).toBe('en')
	})
})
