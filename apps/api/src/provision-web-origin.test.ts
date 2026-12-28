import { describe, expect, it } from 'vitest'

import { ProvisionWebOriginError, resolveProvisionWebOrigin } from './provision-web-origin'

describe('resolveProvisionWebOrigin', () => {
	it('uses an explicitly provided origin, in production and out', () => {
		expect(resolveProvisionWebOrigin({ webOrigin: 'https://faufil.app', isProduction: true })).toBe(
			'https://faufil.app',
		)
		expect(
			resolveProvisionWebOrigin({ webOrigin: 'https://faufil.app', isProduction: false }),
		).toBe('https://faufil.app')
	})

	it('keeps the scheme and host provided (https and a custom port survive)', () => {
		expect(
			resolveProvisionWebOrigin({ webOrigin: 'https://ops.example.com:8443/', isProduction: true }),
		).toBe('https://ops.example.com:8443')
	})

	it('takes the first entry of a comma-separated origin list', () => {
		expect(
			resolveProvisionWebOrigin({
				webOrigin: 'https://faufil.app, https://faufil.org',
				isProduction: true,
			}),
		).toBe('https://faufil.app')
	})

	it('refuses to fall back to a local dev origin in production — throws, so nothing is sent', () => {
		expect(() => resolveProvisionWebOrigin({ webOrigin: undefined, isProduction: true })).toThrow(
			ProvisionWebOriginError,
		)
		expect(() => resolveProvisionWebOrigin({ webOrigin: '   ', isProduction: true })).toThrow(
			ProvisionWebOriginError,
		)
	})

	it('allows the localhost fallback outside production, with no extra configuration', () => {
		expect(resolveProvisionWebOrigin({ webOrigin: undefined, isProduction: false })).toBe(
			'http://localhost:5173',
		)
	})
})
