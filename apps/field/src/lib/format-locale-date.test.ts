import { formatLocaleDate, formatLocaleDateTime } from './format-locale-date'

describe('formatLocaleDateTime', () => {
	const date = new Date(2026, 7, 25, 18, 6)

	it('formats in French regardless of the device locale', () => {
		expect(formatLocaleDateTime('fr', date)).toBe('25/08/2026 18:06')
	})

	it('formats in English when the app language is English', () => {
		expect(formatLocaleDateTime('en', date)).toBe('8/25/26, 6:06 PM')
	})
})

describe('formatLocaleDate', () => {
	const date = new Date(2026, 7, 25, 18, 6)

	it('formats in French regardless of the device locale', () => {
		expect(formatLocaleDate('fr', date)).toBe('25/08/2026')
	})

	it('formats in English when the app language is English', () => {
		expect(formatLocaleDate('en', date)).toBe('8/25/26')
	})
})
