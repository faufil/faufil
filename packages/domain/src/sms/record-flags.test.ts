import { describe, expect, it } from 'vitest'

import { decodeRecordFlags, encodeRecordFlags } from './record-flags'
import { encodeSmsRecord, readSmsRecordAt, smsAccuracyCode } from './sms-record'

const flags = { message: true, sos: true, position: true, status: false, accuracyCode: 31 }

describe('record flags', () => {
	it('keeps one byte, as in the first version, without a status', () => {
		const bytes = encodeRecordFlags(flags)
		expect(bytes).toEqual(Uint8Array.of(0b11111_111))
		expect(decodeRecordFlags(bytes, 0)).toEqual({ ...flags, bytes: 1 })
	})

	it('takes a second byte with a status, which the first version refuses', () => {
		for (const position of [true, false]) {
			const withStatus = { ...flags, status: true, position, accuracyCode: position ? 12 : 0 }
			const bytes = encodeRecordFlags(withStatus)
			expect(bytes).toHaveLength(2)
			expect(decodeRecordFlags(bytes, 0)).toEqual({ ...withStatus, bytes: 2 })
		}
	})

	it('refuses an accuracy without a position', () => {
		expect(decodeRecordFlags(Uint8Array.of(0b00001_000), 0)).toBeNull()
		expect(decodeRecordFlags(Uint8Array.of(0b11111_000, 0b0000_0110), 0)).toBeNull()
		expect(decodeRecordFlags(Uint8Array.of(0b11111_000, 0x80), 0)).toBeNull()
	})
})

describe('a record with the status of the Moyen', () => {
	const key = new Uint8Array(32).fill(3)
	const input = {
		userId: 'u',
		assetId: 'a',
		at: new Date('2026-12-28T10:00:00Z'),
		position: { lat: 45.1, lon: 5.7, accuracyMeters: 20 },
		statusId: 'status-1',
		message: 'Au sommet.',
	}

	it('reads back its status, position and message', () => {
		const bytes = encodeSmsRecord(input, 'operation', key)
		const read = readSmsRecordAt(bytes, 0)
		expect(read?.end).toBe(bytes.length)
		expect(read?.record.statusShortId).toHaveLength(2)
		expect(read?.record.message).toBe('Au sommet.')
		expect(read?.record.position?.accuracyMeters).toBeGreaterThanOrEqual(20)
		expect(smsAccuracyCode(20)).toBeGreaterThan(15)
	})
})
