// Fields shared by the SMS record and the place link, sized as in taille-lien.py.
import type { GeoPoint } from '../geo'
import { readUint, utf8Decode, utf8Encode, writeUint } from './bytes'

/** Times are whole minutes since this date, on 3 bytes: enough until 2057. */
export const SMS_TIME_EPOCH_MS = Date.UTC(2026, 0, 1)
const MINUTE_MS = 60_000
const MAX_MINUTES = 2 ** 24 - 1

export function encodeSmsTime(at: Date): Uint8Array {
	const minutes = Math.floor((at.getTime() - SMS_TIME_EPOCH_MS) / MINUTE_MS)
	if (!Number.isFinite(minutes) || minutes < 0 || minutes > MAX_MINUTES) {
		throw new RangeError(`SMS time out of range: ${at.toISOString()}`)
	}
	return writeUint(minutes, 3)
}

export function decodeSmsTime(bytes: Uint8Array, offset: number): Date {
	return new Date(SMS_TIME_EPOCH_MS + readUint(bytes, offset, 3) * MINUTE_MS)
}

// 1e-5 degree (about 1.1 m): latitude on 25 bits, longitude on 26 bits, 7 bytes together.
const POSITION_SCALE = 1e5
const LON_BITS = 2 ** 26

export function encodeSmsLatLon({ lat, lon }: GeoPoint): Uint8Array {
	if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) {
		throw new RangeError(`SMS position out of range: ${lat}, ${lon}`)
	}
	const latUnits = Math.round((lat + 90) * POSITION_SCALE)
	const lonUnits = Math.round((lon + 180) * POSITION_SCALE)
	return writeUint(latUnits * LON_BITS + lonUnits, 7)
}

/** Returns null for a value outside the globe: a damaged field never becomes a position. */
export function decodeSmsLatLon(bytes: Uint8Array, offset: number): GeoPoint | null {
	const value = readUint(bytes, offset, 7)
	const latUnits = Math.floor(value / LON_BITS)
	const lonUnits = value % LON_BITS
	if (latUnits > 180 * POSITION_SCALE || lonUnits > 360 * POSITION_SCALE) return null
	// Rounded back to 5 decimals so 44.6824 comes back as 44.6824, not 44.682399999.
	const lat = Number((latUnits / POSITION_SCALE - 90).toFixed(5))
	const lon = Number((lonUnits / POSITION_SCALE - 180).toFixed(5))
	return { lat, lon }
}

export const SMS_TEXT_MAX_BYTES = 255

/** A text with its length on 1 byte, in UTF-8. */
export function encodeSmsText(text: string): Uint8Array {
	const bytes = utf8Encode(text)
	if (bytes.length > SMS_TEXT_MAX_BYTES) {
		throw new RangeError(`SMS text over ${SMS_TEXT_MAX_BYTES} bytes`)
	}
	const out = new Uint8Array(bytes.length + 1)
	out[0] = bytes.length
	out.set(bytes, 1)
	return out
}

export function decodeSmsText(
	bytes: Uint8Array,
	offset: number,
): { text: string; end: number } | null {
	const length = bytes[offset]
	if (length === undefined || offset + 1 + length > bytes.length) return null
	const text = utf8Decode(bytes.slice(offset + 1, offset + 1 + length))
	return text === null ? null : { text, end: offset + 1 + length }
}
