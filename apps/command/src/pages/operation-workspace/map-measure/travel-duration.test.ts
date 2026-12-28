import { createI18nInstance } from '@faufil/i18n'
import { beforeAll, describe, expect, it } from 'vitest'

import { formatTravelDuration } from './travel-duration'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

describe('formatTravelDuration', () => {
	const t = (key: string, options?: Record<string, unknown>) => i18n.t(key, options)

	it('counts at least one minute', () => {
		expect(formatTravelDuration(t, 10)).toBe('1 min')
		expect(formatTravelDuration(t, 59 * 60)).toBe('59 min')
	})

	it('pads the minutes past the hour', () => {
		expect(formatTravelDuration(t, 65 * 60)).toBe('1 h 05')
		expect(formatTravelDuration(t, 150 * 60)).toBe('2 h 30')
	})
})
