import { describe, expect, it } from 'vitest'

import { base64UrlEncode, concatBytes } from './bytes'
import { decodeDepositedSmsRecord, deriveSmsRecordKey } from './record-deposit'
import { encodeSmsRecord, verifySmsRecord } from './sms-record'

const OPERATION = '0190b4c2-0000-7000-8000-000000000001'
const LEA = 'user-lea'
const PAUL = 'user-paul'

describe('deriveSmsRecordKey', () => {
	it('gives the same key for the same secret, Operation and person, and another for any change', () => {
		const key = deriveSmsRecordKey('secret', OPERATION, LEA)
		expect(key).toHaveLength(32)
		expect(deriveSmsRecordKey('secret', OPERATION, LEA)).toEqual(key)
		expect(deriveSmsRecordKey('secret', OPERATION, PAUL)).not.toEqual(key)
		expect(deriveSmsRecordKey('other', OPERATION, LEA)).not.toEqual(key)
		expect(deriveSmsRecordKey('secret', '0190b4c2-0000-7000-8000-000000000002', LEA)).not.toEqual(
			key,
		)
	})

	it('cannot be shifted from one field to the next', () => {
		expect(deriveSmsRecordKey('s', 'ab', 'c')).not.toEqual(deriveSmsRecordKey('s', 'a', 'bc'))
	})
})

describe('decodeDepositedSmsRecord', () => {
	const key = deriveSmsRecordKey('secret', OPERATION, LEA)
	const bytes = encodeSmsRecord(
		{
			userId: LEA,
			assetId: 'asset-1',
			at: new Date('2026-12-28T10:00:00Z'),
			position: { lat: 44.68241, lon: 6.12345, accuracyMeters: 12 },
			message: 'Arrivés',
		},
		OPERATION,
		key,
	)

	it('reads one record back, and its signature holds for its author only', () => {
		const record = decodeDepositedSmsRecord(base64UrlEncode(bytes))
		expect(record).toMatchObject({ message: 'Arrivés', at: new Date('2026-12-28T10:00:00Z') })
		expect(record && verifySmsRecord(record, OPERATION, key)).toBe(true)
		const paul = deriveSmsRecordKey('secret', OPERATION, PAUL)
		expect(record && verifySmsRecord(record, OPERATION, paul)).toBe(false)
	})

	it('refuses anything but exactly one record', () => {
		expect(decodeDepositedSmsRecord(base64UrlEncode(concatBytes(bytes, bytes)))).toBeNull()
		expect(decodeDepositedSmsRecord(base64UrlEncode(bytes.slice(0, -1)))).toBeNull()
		expect(decodeDepositedSmsRecord('not base64!')).toBeNull()
		expect(decodeDepositedSmsRecord('')).toBeNull()
	})
})
