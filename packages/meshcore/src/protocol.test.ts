import { describe, expect, it } from 'vitest'

import { MAX_CHANNEL_DATA_LENGTH, decode, encode } from './protocol'

// Any type in the range kept for testing.
const TEST_DATA_TYPE = 0xff46

function frame(...parts: (number | number[])[]): Uint8Array {
	return Uint8Array.from(parts.flat())
}

function fixed(text: string, size: number): number[] {
	const bytes = Array.from(text, (c) => c.charCodeAt(0))
	return [...bytes, ...new Array(size - bytes.length).fill(0)]
}

const u32 = (v: number) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff]

function channelData(data: number[], pathLen = 2) {
	return frame(27, 0x28, 0, 0, 1, pathLen, 0x46, 0xff, data.length, data)
}

describe('MeshCore frames', () => {
	it('reads the device info, with the relay flag from version 9', () => {
		const bytes = frame(
			13,
			9,
			50,
			8,
			u32(123456),
			fixed('3 Dec 2026', 12),
			fixed('Heltec V3', 40),
			fixed('v1.12.0', 20),
			1,
			0,
		)
		expect(decode(bytes)).toEqual({
			kind: 'deviceInfo',
			protocolVersion: 9,
			maxChannels: 8,
			build: '3 Dec 2026',
			model: 'Heltec V3',
			version: 'v1.12.0',
			relay: true,
		})
		expect(decode(bytes.subarray(0, 80))).toMatchObject({ protocolVersion: 9, relay: null })
	})

	it('reads the radio and the name from the self info', () => {
		const bytes = frame(
			5,
			1,
			22,
			22,
			new Array(32).fill(7),
			u32(0),
			u32(0),
			2,
			1,
			5,
			3,
			u32(869525),
			u32(250000),
			11,
			5,
			Array.from('Balise A', (c) => c.charCodeAt(0)),
		)
		expect(decode(bytes)).toEqual({
			kind: 'selfInfo',
			txPower: 22,
			radio: { frequencyKhz: 869525, bandwidthHz: 250000, spreadingFactor: 11, codingRate: 5 },
			name: 'Balise A',
			advertLocationShared: true,
			otherParams: { manualAddContacts: 3, telemetryModes: 5, multiAcks: 2 },
		})
	})

	it('reads the battery in millivolts', () => {
		expect(decode(frame(12, 0x10, 0x0f, u32(1), u32(2)))).toEqual({
			kind: 'battery',
			millivolts: 3856,
		})
	})

	it('reads a channel, its name stopping at the first zero byte', () => {
		const secret = new Array(16).fill(9)
		expect(decode(frame(18, 2, fixed('faufil-essai', 32), secret))).toEqual({
			kind: 'channel',
			channel: { index: 2, name: 'faufil-essai', secret: Uint8Array.from(secret) },
		})
	})

	it('reads channel data with its relay count', () => {
		expect(decode(channelData([1, 2, 3]))).toEqual({
			kind: 'channelData',
			channelIndex: 1,
			hops: 2,
			dataType: TEST_DATA_TYPE,
			data: Uint8Array.from([1, 2, 3]),
		})
		expect(decode(channelData([1], 0xff))).toMatchObject({ hops: 0 })
	})

	it('reads channel data of the maximum length, 165 bytes', () => {
		const data = new Array(MAX_CHANNEL_DATA_LENGTH).fill(0xab)
		const decoded = decode(channelData(data))
		expect(decoded).toMatchObject({ kind: 'channelData' })
		expect(decoded.kind === 'channelData' && decoded.data.length).toBe(165)
	})

	it.each([
		['device info', frame(13, 9, 50, 8)],
		['self info', frame(5, 1, 22)],
		['channel', frame(18, 2, fixed('x', 10))],
		['channel data shorter than its own length byte', channelData([1, 2, 3]).subarray(0, 10)],
	])('flags a truncated %s', (_name, bytes) => {
		expect(decode(bytes)).toMatchObject({ kind: 'truncated', code: bytes[0] })
	})

	it('flags an empty notification as truncated', () => {
		expect(decode(new Uint8Array())).toEqual({ kind: 'truncated', code: -1 })
	})

	it('passes an unknown code through without throwing', () => {
		expect(decode(frame(0x88, 1, 2, 3))).toEqual({ kind: 'other', code: 0x88 })
		expect(decode(frame(0x99))).toEqual({ kind: 'other', code: 0x99 })
	})

	it('reads the region kept by the beacon, or none', () => {
		const key = new Array(16).fill(4)
		expect(decode(frame(28, fixed('#fr', 31), key))).toEqual({
			kind: 'defaultFloodScope',
			scope: { name: '#fr', key: Uint8Array.from(key) },
		})
		expect(decode(frame(28))).toEqual({ kind: 'defaultFloodScope', scope: null })
	})

	it('reads OK, errors, and the waiting-message signal', () => {
		expect(decode(frame(0))).toEqual({ kind: 'ok' })
		expect(decode(frame(1, 6))).toEqual({ kind: 'error', code: 6 })
		expect(decode(frame(1))).toEqual({ kind: 'error', code: 0 })
		expect(decode(frame(10))).toEqual({ kind: 'noMoreMessages' })
		expect(decode(frame(0x83))).toEqual({ kind: 'messagesWaiting' })
	})
})

describe('MeshCore commands', () => {
	it('floods channel data with its type, little-endian', () => {
		expect(Array.from(encode.channelData(1, 0xffff, Uint8Array.from([0xa1, 0xb2, 0xc3])))).toEqual([
			0x3e, 1, 0xff, 0xff, 0xff, 0xa1, 0xb2, 0xc3,
		])
	})

	it('sends 165 bytes of channel data and refuses 166', () => {
		expect(encode.channelData(1, TEST_DATA_TYPE, new Uint8Array(165))).toHaveLength(170)
		expect(() => encode.channelData(1, TEST_DATA_TYPE, new Uint8Array(166))).toThrow(RangeError)
	})

	it('writes the radio settings with the relay byte', () => {
		const bytes = encode.setRadio({
			frequencyKhz: 869495,
			bandwidthHz: 250000,
			spreadingFactor: 11,
			codingRate: 5,
			relay: true,
		})
		expect(Array.from(bytes)).toEqual([11, ...u32(869495), ...u32(250000), 11, 5, 1])
	})

	it('writes a channel as index, 32-byte name and 16-byte secret', () => {
		const bytes = encode.setChannel({
			index: 3,
			name: 'faufil-essai',
			secret: new Uint8Array(16).fill(1),
		})
		expect(bytes).toHaveLength(50)
		expect(Array.from(bytes.subarray(0, 2))).toEqual([32, 3])
		expect(decode(frame(18, Array.from(bytes.subarray(1))))).toMatchObject({
			channel: { name: 'faufil-essai' },
		})
		expect(() => encode.setChannel({ index: 0, name: 'x', secret: new Uint8Array(32) })).toThrow(
			RangeError,
		)
	})

	it('sets the region with its 16-byte key, and takes it off', () => {
		expect(Array.from(encode.setFloodScope(new Uint8Array(16).fill(7)))).toEqual([
			54,
			0,
			...new Array(16).fill(7),
		])
		expect(Array.from(encode.setFloodScope(null))).toEqual([54, 0])
		expect(() => encode.setFloodScope(new Uint8Array(8))).toThrow(RangeError)
	})

	it('keeps the region across restarts with its name and key, and takes it off', () => {
		const bytes = encode.setDefaultFloodScope({ name: '#fr', key: new Uint8Array(16).fill(7) })
		expect(Array.from(bytes)).toEqual([63, ...fixed('#fr', 31), ...new Array(16).fill(7)])
		expect(Array.from(encode.setDefaultFloodScope(null))).toEqual([63])
		expect(Array.from(encode.getDefaultFloodScope())).toEqual([64])
		expect(() => encode.setDefaultFloodScope({ name: '', key: new Uint8Array(16) })).toThrow(
			RangeError,
		)
	})

	it('turns the advert position off, writing the other values back as read', () => {
		const params = { manualAddContacts: 1, telemetryModes: 5, multiAcks: 2 }
		expect(Array.from(encode.setOtherParams(params, false))).toEqual([38, 1, 5, 0, 2])
		expect(Array.from(encode.setOtherParams(params, true))).toEqual([38, 1, 5, 1, 2])
	})

	it('starts the session with the app name after 7 reserved bytes', () => {
		expect(Array.from(encode.appStart('faufil'))).toEqual([
			1, 0, 0, 0, 0, 0, 0, 0, 102, 97, 117, 102, 105, 108,
		])
	})
})
