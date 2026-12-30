import { encodeSmsRecord, smsShortId, verifySmsRecord } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import {
	PACKET_MAX_BYTES,
	buildPacket,
	isPacketOfOperation,
	parsePacket,
	radioMessageRoom,
} from './packet'

const OPERATION = '6f1d0c0e-6a55-4b8f-9d0a-0d3c1d5f7a10'
const KEY = new Uint8Array(32).fill(7)
const at = new Date('2026-12-28T10:00:00Z')
const base = { userId: 'user-a', assetId: 'asset-a', at }

const position = encodeSmsRecord(
	{ ...base, position: { lat: 44.68, lon: 6.12, accuracyMeters: 8 } },
	OPERATION,
	KEY,
)
const status = encodeSmsRecord({ ...base, statusId: 'status-busy' }, OPERATION, KEY)
const sos = encodeSmsRecord({ ...base, sosAttemptId: 'attempt-1' }, OPERATION, KEY)
const message = encodeSmsRecord({ ...base, message: 'On redescend.' }, OPERATION, KEY)

describe('the radio packet', () => {
	it('carries whole records back, SOS first, then status, position and message', () => {
		const built = buildPacket(OPERATION, [
			{ kind: 'message', bytes: message },
			{ kind: 'position', bytes: position },
			{ kind: 'sos', bytes: sos },
			{ kind: 'status', bytes: status },
		])
		expect(built.sent.map((record) => record.kind)).toEqual([
			'sos',
			'status',
			'position',
			'message',
		])
		const parsed = parsePacket(built.packet)
		if (!parsed.ok) throw new Error(parsed.reason)
		expect(parsed.truncated).toBe(false)
		expect(isPacketOfOperation(parsed, OPERATION)).toBe(true)
		expect(isPacketOfOperation(parsed, 'another-operation')).toBe(false)
		expect(parsed.records.map((record) => record.bytes)).toEqual([sos, status, position, message])
		for (const record of parsed.records) expect(verifySmsRecord(record, OPERATION, KEY)).toBe(true)
		expect(parsed.records[1]?.statusShortId).toEqual(smsShortId('status-busy', 2))
	})

	it('keeps a record of the first version readable', () => {
		// No status: the record keeps its one flags byte, as phones not yet updated write it.
		expect(position[11]).toBe(0b100 | (8 << 3))
		const parsed = parsePacket(
			buildPacket(OPERATION, [{ kind: 'position', bytes: position }]).packet,
		)
		if (!parsed.ok) throw new Error(parsed.reason)
		expect(parsed.records[0]?.position).toEqual({ lat: 44.68, lon: 6.12, accuracyMeters: 8 })
		expect(parsed.records[0]?.statusShortId).toBeNull()
	})

	it('leaves for the next packet what does not fit in 165 bytes', () => {
		const long = encodeSmsRecord({ ...base, message: 'x'.repeat(100) }, OPERATION, KEY)
		const built = buildPacket(OPERATION, [
			{ kind: 'message', bytes: long },
			{ kind: 'message', bytes: long },
			{ kind: 'position', bytes: position },
		])
		expect(built.packet.length).toBeLessThanOrEqual(PACKET_MAX_BYTES)
		expect(built.sent.map((record) => record.kind)).toEqual(['position', 'message'])
		expect(built.left).toHaveLength(1)
	})

	it('keeps the whole records of a cut packet and says it was cut', () => {
		const { packet } = buildPacket(OPERATION, [
			{ kind: 'sos', bytes: sos },
			{ kind: 'message', bytes: message },
		])
		const parsed = parsePacket(packet.slice(0, packet.length - 3))
		if (!parsed.ok) throw new Error(parsed.reason)
		expect(parsed.truncated).toBe(true)
		expect(parsed.records.map((record) => record.bytes)).toEqual([sos])
	})

	it('reads a changed record, whose signature then fails', () => {
		const { packet } = buildPacket(OPERATION, [{ kind: 'position', bytes: position }])
		const changed = packet.slice()
		changed[5 + 13] = (changed[5 + 13] ?? 0) ^ 0x01 // inside the position
		const parsed = parsePacket(changed)
		if (!parsed.ok) throw new Error(parsed.reason)
		const record = parsed.records[0]
		if (!record) throw new Error('no record')
		expect(verifySmsRecord(record, OPERATION, KEY)).toBe(false)
	})

	it('refuses a packet of another version or too short', () => {
		const { packet } = buildPacket(OPERATION, [{ kind: 'sos', bytes: sos }])
		const newer = packet.slice()
		newer[0] = 2
		expect(parsePacket(newer)).toEqual({ ok: false, reason: 'unknownVersion' })
		expect(parsePacket(packet.slice(0, 3))).toEqual({ ok: false, reason: 'corrupt' })
	})

	it('gives the room left for a message, and refuses one too long', () => {
		const parts = { position: false, status: false, sos: false }
		const room = radioMessageRoom('', parts).remainingBytes
		const fits = encodeSmsRecord({ ...base, message: 'é'.repeat(room / 2) }, OPERATION, KEY)
		expect(5 + fits.length).toBeLessThanOrEqual(PACKET_MAX_BYTES)
		expect(radioMessageRoom('x'.repeat(room), parts)).toEqual({ fits: true, remainingBytes: 0 })
		expect(radioMessageRoom('x'.repeat(room + 1), parts)).toEqual({
			fits: false,
			remainingBytes: -1,
		})
		const withEverything = { position: true, status: true, sos: true }
		expect(radioMessageRoom('', withEverything).remainingBytes).toBe(room - 18)
		const full = encodeSmsRecord(
			{
				...base,
				message: 'x'.repeat(room - 18),
				position: { lat: 1, lon: 2, accuracyMeters: null },
				statusId: 's',
				sosAttemptId: 'a',
			},
			OPERATION,
			KEY,
		)
		expect(5 + full.length).toBe(PACKET_MAX_BYTES)
	})
})
