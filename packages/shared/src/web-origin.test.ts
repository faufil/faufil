import { afterEach, describe, expect, it } from 'vitest'

import { getWebOrigin } from './web-origin'

describe('getWebOrigin', () => {
	const originalWebOrigin = process.env.FAUFIL_WEB_ORIGIN

	afterEach(() => {
		// biome-ignore lint/performance/noDelete: process.env.X = undefined stringifies to "undefined" in Node, it doesn't unset the var
		if (originalWebOrigin === undefined) delete process.env.FAUFIL_WEB_ORIGIN
		else process.env.FAUFIL_WEB_ORIGIN = originalWebOrigin
	})

	it('falls back to localhost when FAUFIL_WEB_ORIGIN is unset', () => {
		// biome-ignore lint/performance/noDelete: process.env.X = undefined stringifies to "undefined" in Node, it doesn't unset the var
		delete process.env.FAUFIL_WEB_ORIGIN

		expect(getWebOrigin()).toBe('http://localhost:5173')
	})

	it('returns a single-origin value unchanged', () => {
		process.env.FAUFIL_WEB_ORIGIN = 'https://faufil.app'

		expect(getWebOrigin()).toBe('https://faufil.app')
	})

	it('takes only the first origin out of a comma-separated allow-list, never the raw CSV', () => {
		process.env.FAUFIL_WEB_ORIGIN = 'https://faufil.app,https://faufil.org'

		expect(getWebOrigin()).toBe('https://faufil.app')
	})

	it('trims whitespace around the first origin', () => {
		process.env.FAUFIL_WEB_ORIGIN = ' https://faufil.app , https://faufil.org'

		expect(getWebOrigin()).toBe('https://faufil.app')
	})
})
