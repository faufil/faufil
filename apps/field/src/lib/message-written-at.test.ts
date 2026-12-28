import { createI18nInstance } from '@faufil/i18n'

import { formatWrittenAtMention, formatWrittenOrReceived } from './message-written-at'

const t = createI18nInstance('fr').t
const receivedAt = new Date(2026, 11, 22, 17, 31)

describe('formatWrittenAtMention', () => {
	it('names the writing time from 2 minutes of gap', () => {
		expect(formatWrittenAtMention(receivedAt, new Date(2026, 11, 22, 14, 2), 'fr', t)).toBe(
			'Écrit à 14:02',
		)
		expect(formatWrittenAtMention(receivedAt, new Date(2026, 11, 22, 17, 29), 'fr', t)).toBe(
			'Écrit à 17:29',
		)
	})

	it('says nothing under 2 minutes, or without a writing time', () => {
		expect(formatWrittenAtMention(receivedAt, new Date(2026, 11, 22, 17, 30), 'fr', t)).toBeNull()
		expect(formatWrittenAtMention(receivedAt, null, 'fr', t)).toBeNull()
		expect(formatWrittenAtMention(receivedAt, undefined, 'fr', t)).toBeNull()
	})

	it('adds the date when the message was written on another day', () => {
		expect(formatWrittenAtMention(receivedAt, new Date(2026, 11, 21, 23, 50), 'fr', t)).toBe(
			'Écrit le 21/12 à 23:50',
		)
	})
})

describe('formatWrittenOrReceived', () => {
	it('gives the arrival time the same shape', () => {
		const writtenAt = new Date(2026, 11, 21, 23, 50)
		expect(formatWrittenOrReceived('received', receivedAt, writtenAt, 'fr', t)).toBe(
			'Reçu le 22/12 à 17:31',
		)
		expect(
			formatWrittenOrReceived('received', receivedAt, receivedAt, 'en', createI18nInstance('en').t),
		).toMatch(/^Received at /)
	})
})
