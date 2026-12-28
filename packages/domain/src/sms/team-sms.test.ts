import { describe, expect, it } from 'vitest'

import { buildSmsRecordsLink, encodeSmsRecord, parseSmsRecordsLink } from './sms-record'
import { e164PhoneNumberSchema, smsSosAttemptKey, teamSmsContact } from './team-sms'

describe('e164PhoneNumberSchema', () => {
	it('takes a number already in E.164 form only', () => {
		expect(e164PhoneNumberSchema.safeParse('+33612345678').success).toBe(true)
		for (const number of ['0612345678', '+33 6 12 34 56 78', '0033612345678', '+999123', '']) {
			expect(e164PhoneNumberSchema.safeParse(number).success).toBe(false)
		}
	})
})

describe('teamSmsContact', () => {
	const settings = { number: '+33612345678', name: 'PC', enabled: true, teammatesEnabled: false }

	it('gives the number and name when on and filled', () => {
		expect(teamSmsContact(settings)).toEqual({ number: '+33612345678', name: 'PC' })
	})

	it('gives nothing when off or empty', () => {
		expect(teamSmsContact({ ...settings, enabled: false })).toBeNull()
		expect(teamSmsContact({ ...settings, number: null })).toBeNull()
		expect(teamSmsContact(undefined)).toBeNull()
	})
})

describe('smsSosAttemptKey', () => {
	it('is the same from the whole attempt id and from the short id a link carries', () => {
		const operationId = '0190f3a0-0000-7000-8000-000000000001'
		const attemptId = '0190f3a0-0000-7000-8000-0000000000aa'
		const record = encodeSmsRecord(
			{
				userId: 'user-1',
				assetId: '0190f3a0-0000-7000-8000-000000000002',
				at: new Date(Date.UTC(2026, 11, 26, 10, 0)),
				sosAttemptId: attemptId,
			},
			operationId,
			new Uint8Array(32),
		)
		const parsed = parseSmsRecordsLink(buildSmsRecordsLink(operationId, [record]))
		if (!parsed.ok) throw new Error('link refused')
		const shortId = parsed.records[0]?.sosAttemptShortId
		if (!shortId) throw new Error('no SOS in the record')

		expect(smsSosAttemptKey(shortId)).toBe(smsSosAttemptKey(attemptId))
		expect(smsSosAttemptKey(attemptId)).toMatch(/^[0-9a-f]{16}$/)
		expect(smsSosAttemptKey(crypto.randomUUID())).not.toBe(smsSosAttemptKey(attemptId))
	})
})
