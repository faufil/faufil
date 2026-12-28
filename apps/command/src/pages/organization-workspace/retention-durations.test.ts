import { createI18nInstance } from '@faufil/i18n'
import { beforeAll, describe, expect, it } from 'vitest'

import { formatRetention, retentionDaysSchema, retentionOptions } from './retention-durations'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

describe('retention durations', () => {
	it('adds a value outside the choices, in order', () => {
		expect(retentionOptions(45, null)).toEqual([30, 45, 90, 180, 365, 730])
		expect(retentionOptions(180, 30)).toEqual([30, 90, 180, 365, 730])
	})

	it('names whole years in years and anything else in days', () => {
		const t = i18n.t
		expect(formatRetention(30, t)).toBe('30 jours')
		expect(formatRetention(1, t)).toBe('1 jour')
		expect(formatRetention(365, t)).toBe('1 an')
		expect(formatRetention(730, t)).toBe('2 ans')
		expect(formatRetention(400, t)).toBe('400 jours')
	})

	it('keeps the server bounds', () => {
		for (const days of [0, -5, 3651])
			expect(retentionDaysSchema.safeParse(days).success).toBe(false)
		for (const days of [1, 3650]) expect(retentionDaysSchema.safeParse(days).success).toBe(true)
	})
})
