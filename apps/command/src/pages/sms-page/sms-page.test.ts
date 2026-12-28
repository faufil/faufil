import { safeReturnTo } from '@/lib/return-to'
import { describe, expect, it } from 'vitest'

import { smsLinkOfHash } from './sms-page'

// The `/sms` page rebuilds the SMS link from its own hash, which the login page keeps.
describe('smsLinkOfHash', () => {
	it('rebuilds the link the SMS carried, and nothing without a hash', () => {
		expect(smsLinkOfHash('#AQIDBA')).toBe('https://field.faufil.org/s#AQIDBA')
		expect(smsLinkOfHash('AQIDBA')).toBe('https://field.faufil.org/s#AQIDBA')
		expect(smsLinkOfHash('')).toBeNull()
	})

	it('comes back from the login page with its hash', () => {
		expect(safeReturnTo('/sms#AQIDBA-_x')).toBe('/sms#AQIDBA-_x')
	})
})
