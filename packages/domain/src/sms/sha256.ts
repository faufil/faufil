// SHA-256 (FIPS 180-4) and HMAC-SHA-256 (RFC 2104), synchronous and
// without dependency, so the App Terrain can build and check short ids and signatures
// offline. Tested against the FIPS examples and the RFC 4231 vectors.
import { concatBytes } from './bytes'

const K = Uint32Array.from([
	0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
	0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
	0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
	0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
	0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
	0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
	0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
	0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n))

function compress(state: Uint32Array, block: Uint8Array, offset: number, w: Uint32Array): void {
	for (let t = 0; t < 16; t++) {
		const i = offset + t * 4
		w[t] = (block[i] << 24) | (block[i + 1] << 16) | (block[i + 2] << 8) | block[i + 3]
	}
	for (let t = 16; t < 64; t++) {
		const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3)
		const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10)
		w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0
	}
	const v = Array.from(state)
	for (let t = 0; t < 64; t++) {
		const [a, b, c, d, e, f, g, h] = v
		const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
		const t1 = (h + s1 + ((e & f) ^ (~e & g)) + K[t] + w[t]) | 0
		const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
		const t2 = (s0 + ((a & b) ^ (a & c) ^ (b & c))) | 0
		v.splice(0, 8, (t1 + t2) | 0, a, b, c, (d + t1) | 0, e, f, g)
	}
	for (let i = 0; i < 8; i++) state[i] = (state[i] + v[i]) >>> 0
}

export function sha256(message: Uint8Array): Uint8Array {
	const bitLength = message.length * 8
	const padded = new Uint8Array(Math.ceil((message.length + 9) / 64) * 64)
	padded.set(message)
	padded[message.length] = 0x80
	// Messages here are tiny: the 64-bit length fits in its low 6 bytes without loss.
	for (let i = 0; i < 6; i++) {
		padded[padded.length - 1 - i] = Math.floor(bitLength / 2 ** (8 * i)) & 0xff
	}
	const state = Uint32Array.from([
		0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
	])
	const w = new Uint32Array(64)
	for (let offset = 0; offset < padded.length; offset += 64) compress(state, padded, offset, w)
	const out = new Uint8Array(32)
	for (let i = 0; i < 8; i++) {
		const word = state[i]
		out.set([word >>> 24, (word >>> 16) & 0xff, (word >>> 8) & 0xff, word & 0xff], i * 4)
	}
	return out
}

export function hmacSha256(key: Uint8Array, message: Uint8Array): Uint8Array {
	const blockKey = new Uint8Array(64)
	blockKey.set(key.length > 64 ? sha256(key) : key)
	const inner = blockKey.map((byte) => byte ^ 0x36)
	const outer = blockKey.map((byte) => byte ^ 0x5c)
	return sha256(concatBytes(outer, sha256(concatBytes(inner, message))))
}
