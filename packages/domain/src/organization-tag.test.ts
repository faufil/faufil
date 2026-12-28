import { describe, expect, it } from 'vitest'

import { organizationTagBase, organizationTagCandidate } from './organization-tag'

describe('organizationTagBase', () => {
	it('takes the initials of a name of several words', () => {
		expect(organizationTagBase('Association du Val')).toBe('ADV')
	})

	it('takes the first four letters of a single word, without accents', () => {
		expect(organizationTagBase('Éclaireurs')).toBe('ECLA')
		expect(organizationTagBase('Val')).toBe('VAL')
	})

	it('splits on hyphens and apostrophes, and drops accents from initials', () => {
		expect(organizationTagBase("Secours du Val-d'Étang")).toBe('SDVDE')
	})

	it('falls back to ORG for a name without any Latin letter or digit', () => {
		expect(organizationTagBase('Красный Крест')).toBe('ORG')
		expect(organizationTagBase('東京')).toBe('ORG')
	})
})

describe('organizationTagCandidate', () => {
	it('is the base first, then the base followed by 2, 3…', () => {
		expect(organizationTagCandidate('ADV', 1)).toBe('ADV')
		expect(organizationTagCandidate('ADV', 2)).toBe('ADV2')
		expect(organizationTagCandidate('ADV', 10)).toBe('ADV10')
	})
})
