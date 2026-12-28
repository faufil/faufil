import { describe, expect, it } from 'vitest'
import { base64UrlDecode, base64UrlEncode, crc16, utf8Decode, utf8Encode } from './bytes'
import { hmacSha256, sha256 } from './sha256'

const hex = (bytes: Uint8Array) =>
	Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
const fromHex = (text: string) =>
	Uint8Array.from(text.match(/../g) ?? [], (h) => Number.parseInt(h, 16))
const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0))

describe('sha256 (FIPS 180-4 examples)', () => {
	it.each([
		['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
		['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
		[
			'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
			'248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
		],
	])('hashes %j', (message, digest) => {
		expect(hex(sha256(ascii(message)))).toBe(digest)
	})

	it('hashes one million "a"', () => {
		expect(hex(sha256(new Uint8Array(1_000_000).fill(0x61)))).toBe(
			'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0',
		)
	})
})

describe('hmacSha256 (RFC 4231 test cases)', () => {
	const bigKey = new Uint8Array(131).fill(0xaa)
	it.each([
		[
			new Uint8Array(20).fill(0x0b),
			ascii('Hi There'),
			'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7',
		],
		[
			ascii('Jefe'),
			ascii('what do ya want for nothing?'),
			'5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
		],
		[
			new Uint8Array(20).fill(0xaa),
			new Uint8Array(50).fill(0xdd),
			'773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe',
		],
		[
			fromHex('0102030405060708090a0b0c0d0e0f10111213141516171819'),
			new Uint8Array(50).fill(0xcd),
			'82558a389a443c0ea4cc819899f2083a85f0faa3e578f8077a2e3ff46729665b',
		],
		[
			bigKey,
			ascii('Test Using Larger Than Block-Size Key - Hash Key First'),
			'60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54',
		],
		[
			bigKey,
			ascii(
				'This is a test using a larger than block-size key and a larger than block-size data. The key needs to be hashed before being used by the HMAC algorithm.',
			),
			'9b09ffa71b942fcb27635fbcd5b0e944bfdc63644f0713938a7f51535c3a35e2',
		],
	])('case %#', (key, data, mac) => {
		expect(hex(hmacSha256(key, data))).toBe(mac)
	})

	it('case 5, truncated to 128 bits', () => {
		const key = new Uint8Array(20).fill(0x0c)
		expect(hex(hmacSha256(key, ascii('Test With Truncation')).slice(0, 16))).toBe(
			'a3b6167473100ee06e0c796c2955552b',
		)
	})
})

describe('utf8', () => {
	it.each(['', 'Binôme Laval', 'œ€ 🚒 ligne\nsuivante', '日本'])('round-trips %j', (text) => {
		expect(utf8Decode(utf8Encode(text))).toBe(text)
	})

	it('encodes like the platform', () => {
		expect(hex(utf8Encode('é🚒'))).toBe('c3a9f09f9a92')
	})

	it.each(['c3', 'c328', 'c0af', 'eda080', 'f4908080'])('refuses malformed %s', (bytes) => {
		expect(utf8Decode(fromHex(bytes))).toBeNull()
	})
})

describe('base64url', () => {
	it.each([
		['', ''],
		['66', 'Zg'],
		['666f', 'Zm8'],
		['666f6f', 'Zm9v'],
		['fbff', '-_8'],
	])('encodes %s as %j (RFC 4648)', (bytes, text) => {
		expect(base64UrlEncode(fromHex(bytes))).toBe(text)
		expect(hex(base64UrlDecode(text) ?? new Uint8Array([0xff, 0xff, 0xff]))).toBe(bytes)
	})

	it.each(['Z', 'Zm9v+', 'Zh', 'Zm9'])('refuses %j', (text) => {
		expect(base64UrlDecode(text)).toBeNull()
	})
})

describe('crc16', () => {
	it('matches the CRC-16/CCITT-FALSE check value', () => {
		expect(hex(crc16(ascii('123456789')))).toBe('29b1')
	})
})
