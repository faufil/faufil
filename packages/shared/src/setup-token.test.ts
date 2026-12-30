import { afterEach, describe, expect, it, vi } from 'vitest'

import { isSetupTokenGenerated, matchesSetupToken, setupLink, setupToken } from './setup-token'

afterEach(() => vi.unstubAllEnvs())

describe('setup token', () => {
	it('generates one token per process when none is configured', () => {
		vi.stubEnv('FAUFIL_SETUP_TOKEN', undefined)
		expect(isSetupTokenGenerated()).toBe(true)
		expect(setupToken()).toMatch(/^[\w-]{32}$/)
		expect(setupToken()).toBe(setupToken())
		expect(matchesSetupToken(setupToken())).toBe(true)
		expect(matchesSetupToken(`${setupToken()}x`)).toBe(false)
		expect(matchesSetupToken('')).toBe(false)
	})

	it('puts the token in the fragment of the setup link', () => {
		expect(setupLink('https://faufil.example/', 'a+b')).toBe(
			'https://faufil.example/setup#token=a%2Bb',
		)
	})
})
