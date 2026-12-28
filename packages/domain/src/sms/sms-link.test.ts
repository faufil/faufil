import { describe, expect, it } from 'vitest'
import { base64UrlDecode, base64UrlEncode, concatBytes, crc16, utf8Encode } from './bytes'
import { findSmsLinks, resolveSmsShortId, smsShortId } from './link-frame'
import { buildSmsPlaceLink, parseSmsPlaceLink } from './place-link'
import {
	type SmsRecordInput,
	buildSmsRecordsLink,
	encodeSmsRecord,
	parseSmsRecordsLink,
	smsAccuracyCode,
	smsSosAttemptShortId,
	verifySmsRecord,
} from './sms-record'

const OPERATION = 'op-0192f7b2'
const KEY = utf8Encode('cle Sacha')
const AT = new Date('2026-12-25T15:08:00Z')
const sacha: SmsRecordInput = {
	userId: 'person-sacha',
	assetId: 'asset-valcroissant',
	at: AT,
	position: { lat: 44.73912, lon: 5.4221, accuracyMeters: 8 },
}
const linkOf = (...inputs: SmsRecordInput[]) =>
	buildSmsRecordsLink(
		OPERATION,
		inputs.map((input) => encodeSmsRecord(input, OPERATION, KEY)),
	)

describe('SMS records link', () => {
	it('round-trips a position', () => {
		const parsed = parseSmsRecordsLink(linkOf(sacha))
		expect(parsed.ok).toBe(true)
		if (!parsed.ok) return
		expect(parsed.operationShortId).toEqual(smsShortId(OPERATION))
		const [record] = parsed.records
		expect(record?.userShortId).toEqual(smsShortId('person-sacha'))
		expect(record?.assetShortId).toEqual(smsShortId('asset-valcroissant'))
		expect(record?.at).toEqual(AT)
		expect(record?.position).toEqual({ lat: 44.73912, lon: 5.4221, accuracyMeters: 8 })
		expect(record?.sosAttemptShortId).toBeNull()
		expect(record?.message).toBeNull()
	})

	it('round-trips a SOS without position and messages with accents, emoji and new lines', () => {
		const message = 'Binôme blessé 🚑\nOn descend « vers » la citerne.'
		const parsed = parseSmsRecordsLink(
			linkOf({ ...sacha, position: undefined, sosAttemptId: 'attempt-1' }, { ...sacha, message }),
		)
		if (!parsed.ok) throw new Error(parsed.reason)
		expect(parsed.records[0]?.position).toBeNull()
		expect(parsed.records[0]?.sosAttemptShortId).toEqual(smsSosAttemptShortId('attempt-1'))
		expect(parsed.records[1]?.message).toBe(message)
	})

	it('reads an empty message as no message', () => {
		const parsed = parseSmsRecordsLink(linkOf({ ...sacha, message: '' }))
		expect(parsed.ok && parsed.records[0]?.message).toBeNull()
	})

	it('keeps the time to the minute', () => {
		const parsed = parseSmsRecordsLink(
			linkOf({ ...sacha, at: new Date('2026-12-25T15:08:59.900Z') }),
		)
		expect(parsed.ok && parsed.records[0]?.at).toEqual(AT)
	})

	it('refuses a time before 2026 or a position off the globe', () => {
		expect(() => linkOf({ ...sacha, at: new Date('2025-12-31T23:59:00Z') })).toThrow(RangeError)
		expect(() => linkOf({ ...sacha, position: { lat: 91, lon: 0, accuracyMeters: 1 } })).toThrow(
			RangeError,
		)
	})

	it('signs each record for its person and Operation', () => {
		const parsed = parseSmsRecordsLink(linkOf(sacha))
		if (!parsed.ok) throw new Error(parsed.reason)
		const [record] = parsed.records
		if (!record) throw new Error('no record')
		expect(verifySmsRecord(record, OPERATION, KEY)).toBe(true)
		expect(verifySmsRecord(record, OPERATION, utf8Encode('cle Marion'))).toBe(false)
		expect(verifySmsRecord(record, 'op-other', KEY)).toBe(false)
	})

	it('lets a relay put a received record back as is, signature included', () => {
		const first = parseSmsRecordsLink(linkOf(sacha))
		if (!first.ok || !first.records[0]) throw new Error('no record')
		const mine = encodeSmsRecord(
			{ ...sacha, userId: 'person-marion' },
			OPERATION,
			utf8Encode('cle Marion'),
		)
		const relayed = parseSmsRecordsLink(
			buildSmsRecordsLink(OPERATION, [mine, first.records[0].bytes]),
		)
		if (!relayed.ok || !relayed.records[1]) throw new Error('not relayed')
		expect(verifySmsRecord(relayed.records[1], OPERATION, KEY)).toBe(true)
	})

	// Sizes from docs/design-refs/2322-sms/source/taille-lien.py, 5 characters either way.
	it.each([
		['position', [sacha], 73],
		['SOS', [{ ...sacha, sosAttemptId: 'attempt-1' }], 83],
		['position and 100-letter message', [{ ...sacha, message: 'x'.repeat(100) }], 207],
		['ten positions', Array.from({ length: 10 }, () => sacha), 397],
	])('a %s link is about %i characters', (_name, inputs, size) => {
		expect(Math.abs(linkOf(...(inputs as SmsRecordInput[])).length - size)).toBeLessThanOrEqual(5)
	})

	it('always ends with a letter or a digit', () => {
		for (let minute = 0; minute < 300; minute++) {
			const link = linkOf({ ...sacha, at: new Date(AT.getTime() + minute * 60_000) })
			expect(link).toMatch(/[A-Za-z0-9]$/)
			expect(parseSmsRecordsLink(link).ok).toBe(true)
		}
	})

	it('refuses the link cut at any length', () => {
		const link = linkOf(sacha, { ...sacha, message: 'Tout va bien' })
		const start = link.indexOf('#') + 1
		for (let length = start; length < link.length; length++) {
			expect(parseSmsRecordsLink(link.slice(0, length)).ok, `cut at ${length}`).toBe(false)
		}
	})

	it('refuses the link with any one character changed', () => {
		const link = linkOf(sacha, { ...sacha, sosAttemptId: 'a', message: 'Tout va bien' })
		const start = link.indexOf('#') + 1
		const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
		for (let i = start; i < link.length; i++) {
			for (const char of alphabet) {
				if (char === link[i]) continue
				const changed = link.slice(0, i) + char + link.slice(i + 1)
				expect(parseSmsRecordsLink(changed).ok, `${char} at ${i}`).toBe(false)
			}
		}
	})

	it('refuses an unknown version and a text that is no link', () => {
		const link = linkOf(sacha)
		const bytes = base64UrlDecode(link.slice(link.indexOf('#') + 1)) ?? new Uint8Array()
		const body = Uint8Array.of(2, ...bytes.slice(1, -2))
		const v2 = `https://field.faufil.org/s#${base64UrlEncode(concatBytes(body, crc16(body)))}`
		expect(parseSmsRecordsLink(v2)).toEqual({ ok: false, reason: 'unknownVersion' })
		expect(parseSmsRecordsLink('https://field.faufil.org/s#')).toEqual({
			ok: false,
			reason: 'corrupt',
		})
		expect(parseSmsRecordsLink('bonjour')).toEqual({ ok: false, reason: 'notALink' })
	})
})

describe('accuracy code', () => {
	it.each([
		[0, 0],
		[8, 8],
		[15, 15],
		[15.2, 16],
		[100, 24],
		[406, 30],
		[407, 31],
		[null, 31],
	])('%s m gives code %i', (meters, code) => {
		expect(smsAccuracyCode(meters)).toBe(code)
	})
})

describe('short ids', () => {
	it('finds the one id behind a short id', () => {
		expect(resolveSmsShortId(smsShortId('b'), ['a', 'b', 'c'])).toEqual({ ok: true, id: 'b' })
		expect(resolveSmsShortId(smsShortId('z'), ['a', 'b'])).toEqual({ ok: false, reason: 'unknown' })
	})

	it('refuses a short id shared by two entries', () => {
		// Two ids whose SHA-256 starts with the same 4 bytes (c059401d), found by a birthday search.
		const short = smsShortId('person-17912')
		expect(smsShortId('person-44029')).toEqual(short)
		expect(resolveSmsShortId(short, ['person-17912', 'person-44029'])).toEqual({
			ok: false,
			reason: 'ambiguous',
		})
		expect(resolveSmsShortId(short, ['person-17912', 'person-1'])).toEqual({
			ok: true,
			id: 'person-17912',
		})
	})
})

describe('place link', () => {
	const citerne = {
		kind: 'poi' as const,
		id: 'poi-citerne',
		name: 'Citerne de Laval',
		lat: 44.6824,
		lon: 5.4513,
		at: AT,
	}

	it('round-trips a POI with its name', () => {
		const link = buildSmsPlaceLink(OPERATION, citerne)
		expect(link.startsWith('https://field.faufil.org/p#')).toBe(true)
		expect(Math.abs(link.length - 79)).toBeLessThanOrEqual(5)
		const parsed = parseSmsPlaceLink(link)
		expect(parsed).toEqual({
			ok: true,
			place: {
				kind: 'poi',
				operationShortId: smsShortId(OPERATION),
				shortId: smsShortId('poi-citerne'),
				at: AT,
				lat: 44.6824,
				lon: 5.4513,
				name: 'Citerne de Laval',
			},
		})
	})

	it('round-trips a Moyen position with an emoji in its name, on another origin', () => {
		const link = buildSmsPlaceLink(
			OPERATION,
			{ ...citerne, kind: 'asset', name: 'VSAV 2 🚑', lat: -33.857, lon: 151.215 },
			'https://terrain.example.org/',
		)
		expect(link.startsWith('https://terrain.example.org/p#')).toBe(true)
		const parsed = parseSmsPlaceLink(link)
		expect(parsed.ok && parsed.place).toMatchObject({
			kind: 'asset',
			name: 'VSAV 2 🚑',
			lat: -33.857,
		})
	})

	it('refuses a records link and a cut place link', () => {
		expect(parseSmsPlaceLink(linkOf(sacha)).ok).toBe(false)
		const link = buildSmsPlaceLink(OPERATION, citerne)
		for (let length = link.indexOf('#') + 1; length < link.length; length++) {
			expect(parseSmsPlaceLink(link.slice(0, length)).ok).toBe(false)
		}
	})
})

describe('findSmsLinks', () => {
	const link = linkOf({ ...sacha, message: 'On descend vers la citerne.' })
	const hash = link.slice(link.indexOf('#') + 1)

	it('finds the link in a whole SMS', () => {
		expect(findSmsLinks(`Patrouille Valcroissant, 15:12\nOn descend.\n\n${link}`)).toEqual([
			{ link, error: null },
		])
	})

	it('joins a link wrapped over several lines, and leaves out the word after it', () => {
		const wrapped = `${link.slice(0, link.indexOf('#') + 1)}${hash.slice(0, 20)}\n${hash.slice(20, 50)}\r\n ${hash.slice(50)}\nMerci`
		expect(findSmsLinks(`Texte\n${wrapped}`)).toEqual([{ link, error: null }])
	})

	it('finds a records link and a place link in the same text', () => {
		const place = buildSmsPlaceLink(OPERATION, {
			kind: 'poi',
			id: 'p',
			name: 'P',
			lat: 1,
			lon: 2,
			at: AT,
		})
		expect(findSmsLinks(`${link} puis ${place}.`)).toEqual([
			{ link, error: null },
			{ link: place, error: null },
		])
	})

	it('reports a damaged link and a link of a newer version', () => {
		expect(findSmsLinks(`Texte ${link.slice(0, -3)}`)).toEqual([
			{ link: link.slice(0, -3), error: 'corrupt' },
		])
		const bytes = base64UrlDecode(hash) ?? new Uint8Array()
		const body = Uint8Array.of(2, ...bytes.slice(1, -2))
		const v2 = `https://field.faufil.org/s#${base64UrlEncode(concatBytes(body, crc16(body)))}`
		expect(findSmsLinks(`${v2}\nMerci`)).toEqual([{ link: v2, error: 'unknownVersion' }])
		expect(findSmsLinks('Rien ici')).toEqual([])
	})
})
