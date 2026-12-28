import { beforeEach, describe, expect, it } from 'vitest'

import { getStoredLanguage, setStoredLanguage } from './language-storage'

beforeEach(() => {
	window.localStorage.clear()
})

describe('getStoredLanguage / setStoredLanguage', () => {
	it('returns undefined when nothing has been stored yet', () => {
		expect(getStoredLanguage()).toBeUndefined()
	})

	it('returns the previously stored language', () => {
		setStoredLanguage('en')

		expect(getStoredLanguage()).toBe('en')
	})
})
