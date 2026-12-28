// Byte helpers for the SMS links, written by hand because the domain
// package targets plain ES2022 (no TextEncoder, btoa or WebCrypto in its types) and must run
// the same way on a phone without internet.

export function concatBytes(...parts: Uint8Array[]): Uint8Array {
	const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
	let offset = 0
	for (const part of parts) {
		out.set(part, offset)
		offset += part.length
	}
	return out
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
	if (a.length !== b.length) return false
	let diff = 0
	for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
	return diff === 0
}

function utf8Length(codePoint: number): number {
	if (codePoint < 0x80) return 1
	if (codePoint < 0x800) return 2
	return codePoint < 0x10000 ? 3 : 4
}

export function utf8Encode(text: string): Uint8Array {
	const out: number[] = []
	for (const char of text) {
		const cp = char.codePointAt(0) ?? 0
		const length = utf8Length(cp)
		if (length === 1) {
			out.push(cp)
			continue
		}
		const lead = [0, 0, 0xc0, 0xe0, 0xf0][length]
		out.push(lead | (cp >> (6 * (length - 1))))
		for (let i = length - 2; i >= 0; i--) out.push(0x80 | ((cp >> (6 * i)) & 0x3f))
	}
	return Uint8Array.from(out)
}

function utf8SequenceLength(lead: number): number {
	if (lead < 0x80) return 1
	if (lead >= 0xc2 && lead < 0xe0) return 2
	if (lead >= 0xe0 && lead < 0xf0) return 3
	return lead >= 0xf0 && lead < 0xf5 ? 4 : 0
}

/** Strict UTF-8 decoding: returns null on any malformed sequence instead of guessing. */
export function utf8Decode(bytes: Uint8Array): string | null {
	let text = ''
	let i = 0
	while (i < bytes.length) {
		const lead = bytes[i]
		const length = utf8SequenceLength(lead)
		if (length === 0 || i + length > bytes.length) return null
		let cp = length === 1 ? lead : lead & (0xff >> (length + 1))
		for (let k = 1; k < length; k++) {
			const next = bytes[i + k]
			if ((next & 0xc0) !== 0x80) return null
			cp = (cp << 6) | (next & 0x3f)
		}
		if (utf8Length(cp) !== length || cp > 0x10ffff || (cp >= 0xd800 && cp < 0xe000)) return null
		text += String.fromCodePoint(cp)
		i += length
	}
	return text
}

const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

/** base64url without padding (RFC 4648 §5). */
export function base64UrlEncode(bytes: Uint8Array): string {
	let out = ''
	for (let i = 0; i < bytes.length; i += 3) {
		const chunk = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0)
		const chars = Math.min(4, Math.ceil(((bytes.length - i) * 8) / 6))
		for (let k = 0; k < chars; k++) out += BASE64URL[(chunk >> (18 - 6 * k)) & 0x3f]
	}
	return out
}

/** Returns null for a character outside base64url or an impossible length. */
export function base64UrlDecode(text: string): Uint8Array | null {
	if (text.length % 4 === 1) return null
	const out = new Uint8Array(Math.floor((text.length * 6) / 8))
	let buffer = 0
	let bits = 0
	let o = 0
	for (const char of text) {
		const value = BASE64URL.indexOf(char)
		if (value < 0) return null
		buffer = ((buffer << 6) | value) & 0xffffff
		bits += 6
		if (bits >= 8) {
			bits -= 8
			out[o++] = (buffer >> bits) & 0xff
		}
	}
	// The unused low bits of the last character must be zero: otherwise two texts would
	// decode to the same bytes and a changed last character could go unnoticed.
	if ((buffer & ((1 << bits) - 1)) !== 0) return null
	return out
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), as in taille-lien.py. */
export function crc16(bytes: Uint8Array): Uint8Array {
	let crc = 0xffff
	for (const byte of bytes) {
		crc ^= byte << 8
		for (let k = 0; k < 8; k++)
			crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
	}
	return Uint8Array.of(crc >> 8, crc & 0xff)
}

export function readUint(bytes: Uint8Array, offset: number, length: number): number {
	let value = 0
	for (let i = 0; i < length; i++) value = value * 256 + bytes[offset + i]
	return value
}

export function writeUint(value: number, length: number): Uint8Array {
	const out = new Uint8Array(length)
	let rest = value
	for (let i = length - 1; i >= 0; i--) {
		out[i] = rest % 256
		rest = Math.floor(rest / 256)
	}
	return out
}
