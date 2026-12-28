import { createI18nInstance } from '@faufil/i18n'
import { beforeAll, describe, expect, it } from 'vitest'

import { joinLinkMeta } from './join-link-meta'

const fr = createI18nInstance('fr')
const en = createI18nInstance('en')

beforeAll(async () => {
	for (const i18n of [fr, en]) {
		if (!i18n.isInitialized) {
			await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
		}
	}
})

const now = new Date(2026, 11, 23, 18, 0)
const today = new Date(2026, 11, 23, 16, 40)
const yesterday = new Date(2026, 11, 22, 9, 5)
const time = (date: Date, locale: string) =>
	new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(date)

describe('joinLinkMeta', () => {
	it('names the creator, the day and the arrivals', () => {
		const line = joinLinkMeta(
			{
				createdByName: 'Camille Martin',
				createdByEmail: 'c@x.test',
				createdAt: today,
				joinedCount: 6,
			},
			fr.t,
			'fr',
			now,
		)
		expect(line).toBe(`Créé par Camille Martin, aujourd'hui ${time(today, 'fr')} · 6 arrivées`)
	})

	it('falls back to the e-mail, then to the date alone', () => {
		const byEmail = joinLinkMeta(
			{ createdByName: null, createdByEmail: 'c@x.test', createdAt: yesterday, joinedCount: 1 },
			fr.t,
			'fr',
			now,
		)
		expect(byEmail).toBe(`Créé par c@x.test, hier ${time(yesterday, 'fr')} · 1 arrivée`)

		const anonymous = joinLinkMeta(
			{ createdByName: null, createdByEmail: null, createdAt: yesterday, joinedCount: 0 },
			fr.t,
			'fr',
			now,
		)
		expect(anonymous).toBe(`hier ${time(yesterday, 'fr')} · Aucune arrivée`)
	})

	it('reads in English', () => {
		const line = joinLinkMeta(
			{ createdByName: 'Camille Martin', createdByEmail: null, createdAt: today, joinedCount: 2 },
			en.t,
			'en',
			now,
		)
		expect(line).toBe(`Created by Camille Martin, today ${time(today, 'en')} · 2 arrivals`)
	})
})
