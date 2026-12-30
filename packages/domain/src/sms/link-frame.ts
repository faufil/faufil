// The frame shared by the two SMS links. A link is
// `<origin>/<kind>#<base64url>`: everything after `#` stays on the phone (never in a server log).
// The bytes are: version (1), payload, an optional 0x00 pad, CRC-16 (2). The pad is added only
// when the text would end with `-` or `_`, which an SMS app may leave out of the link it
// underlines: the link then always ends with a letter or a digit.
import {
	base64UrlDecode,
	base64UrlEncode,
	bytesEqual,
	concatBytes,
	crc16,
	utf8Encode,
} from './bytes'
import { sha256 } from './sha256'

export const SMS_LINK_VERSION = 1
export const SMS_LINK_DEFAULT_ORIGIN = 'https://field.faufil.org'

/** `s`: one or more signed records. `p`: a place (POI or asset position). */
export type SmsLinkKind = 's' | 'p'

export type SmsLinkError = 'notALink' | 'corrupt' | 'unknownVersion'

const SHORT_ID_BYTES = 4 // A status takes 2 (record-flags.ts): `resolveSmsShortId` reads the length.

/** First bytes (4 by default) of the SHA-256 of an id: a link carries no full id and no name. */
export function smsShortId(id: string, length = SHORT_ID_BYTES): Uint8Array {
	return sha256(utf8Encode(id)).slice(0, length)
}

export type ShortIdMatch = { ok: true; id: string } | { ok: false; reason: 'unknown' | 'ambiguous' }

/** Finds the one id behind a short id. Two candidates with the same short id: refused. */
export function resolveSmsShortId(
	shortId: Uint8Array,
	candidateIds: readonly string[],
): ShortIdMatch {
	const matches = [...new Set(candidateIds)].filter((id) =>
		bytesEqual(smsShortId(id, shortId.length), shortId),
	)
	if (matches.length === 1 && matches[0] !== undefined) return { ok: true, id: matches[0] }
	return { ok: false, reason: matches.length === 0 ? 'unknown' : 'ambiguous' }
}

function endsWithLetterOrDigit(text: string): boolean {
	return !/[-_]$/.test(text)
}

export function encodeSmsLink(
	kind: SmsLinkKind,
	payload: Uint8Array,
	origin = SMS_LINK_DEFAULT_ORIGIN,
): string {
	const body = concatBytes(Uint8Array.of(SMS_LINK_VERSION), payload)
	let hash = base64UrlEncode(concatBytes(body, crc16(body)))
	if (!endsWithLetterOrDigit(hash)) {
		// One more byte makes the length 1 mod 3: the last character then carries 2 bits of
		// the CRC and 4 zero bits, so it is one of A, Q, g, w.
		const padded = concatBytes(body, Uint8Array.of(0))
		hash = base64UrlEncode(concatBytes(padded, crc16(padded)))
	}
	return `${origin.replace(/\/+$/, '')}/${kind}#${hash}`
}

export type DecodedFrame =
	| { ok: true; kind: SmsLinkKind; payload: Uint8Array }
	| { ok: false; reason: SmsLinkError }

const LINK_PATTERN = /^https?:\/\/[^/#\s]+\/([sp])#([A-Za-z0-9_-]*)$/

/**
 * Checks the CRC and the version, and returns the payload. The payload may end with the 0x00
 * pad: each format knows its own length and ignores one trailing zero byte.
 */
export function decodeSmsLink(link: string): DecodedFrame {
	const match = LINK_PATTERN.exec(link.trim())
	if (!match) return { ok: false, reason: 'notALink' }
	const bytes = base64UrlDecode(match[2] ?? '')
	if (!bytes || bytes.length < 4) return { ok: false, reason: 'corrupt' }
	const body = bytes.slice(0, -2)
	if (!bytesEqual(crc16(body), bytes.slice(-2))) return { ok: false, reason: 'corrupt' }
	if (body[0] !== SMS_LINK_VERSION) return { ok: false, reason: 'unknownVersion' }
	return { ok: true, kind: match[1] === 'p' ? 'p' : 's', payload: body.slice(1) }
}

/** True when only the optional pad byte is left, or nothing. */
export function isFrameEnd(payload: Uint8Array, offset: number): boolean {
	const rest = payload.length - offset
	return rest === 0 || (rest === 1 && payload[offset] === 0)
}

const LINK_START = /https?:\/\/[^/#\s]+\/[sp]#/g
const HASH_CHAR = /[A-Za-z0-9_-]/

export interface FoundSmsLink {
	link: string
	/** Null for a link that reads; otherwise why it does not (cut, changed, newer version). */
	error: SmsLinkError | null
}

/**
 * Finds the SMS links in a pasted text. An SMS app may wrap a long link over several lines,
 * so the link goes on across white space; the longest prefix that passes the CRC wins, which
 * leaves out a word that follows the link on the next line. A link that never passes is
 * returned whole, with its error, so the reader can say it is damaged.
 */
export function findSmsLinks(text: string): FoundSmsLink[] {
	const found: FoundSmsLink[] = []
	for (const start of text.matchAll(LINK_START)) {
		const pieces = hashPieces(text, (start.index ?? 0) + start[0].length)
		found.push(bestLink(start[0], pieces))
	}
	return found
}

function bestLink(prefix: string, pieces: string[]): FoundSmsLink {
	for (let count = pieces.length; count >= 1; count--) {
		const link = prefix + pieces.slice(0, count).join('')
		const decoded = decodeSmsLink(link)
		// `unknownVersion` comes after the CRC check: the link is whole, only newer.
		if (decoded.ok || decoded.reason === 'unknownVersion') {
			return { link, error: decoded.ok ? null : decoded.reason }
		}
	}
	return { link: prefix + (pieces[0] ?? ''), error: 'corrupt' }
}

function hashPieces(text: string, from: number): string[] {
	const pieces: string[] = []
	let current = ''
	for (let i = from; i < text.length; i++) {
		const char = text[i] ?? ''
		if (HASH_CHAR.test(char)) {
			current += char
		} else if (/\s/.test(char) && current !== '') {
			pieces.push(current)
			current = ''
		} else if (!/\s/.test(char)) {
			break
		}
	}
	if (current !== '') pieces.push(current)
	return pieces
}
