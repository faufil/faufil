import { describe, expect, it } from 'vitest'

import { parseBrowserName } from './parse-browser-name'

describe('parseBrowserName', () => {
	it('recognizes Firefox', () => {
		expect(
			parseBrowserName(
				'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0',
			),
		).toBe('Firefox')
	})

	it('recognizes Chrome, not Safari (Chrome UA also carries "Safari")', () => {
		expect(
			parseBrowserName(
				'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
			),
		).toBe('Chrome')
	})

	it('recognizes Safari', () => {
		expect(
			parseBrowserName(
				'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
			),
		).toBe('Safari')
	})

	it('recognizes Edge, not Chrome (Edge UA also carries "Chrome")', () => {
		expect(
			parseBrowserName(
				'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 Edg/129.0.0.0',
			),
		).toBe('Edge')
	})

	it('recognizes Chrome on iOS (CriOS)', () => {
		expect(
			parseBrowserName(
				'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/125.0.6422.80 Mobile/15E148 Safari/604.1',
			),
		).toBe('Chrome')
	})

	it('returns null for an unrecognized user agent', () => {
		expect(parseBrowserName('some-bot/1.0')).toBeNull()
	})

	it('returns null when there is no user agent', () => {
		expect(parseBrowserName(null)).toBeNull()
	})
})
