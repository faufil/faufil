import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { buildSmsRecordsLink, encodeSmsRecord } from './sms-record'

// `field.faufil.org/s` reads the link in the browser with its own copy of the decoder
// (universal-link/s.html is a static page). It runs here against the real encoder.
type Read =
	| { ok: false; reason: string }
	| {
			ok: true
			records: Array<{
				kind: string
				at: Date
				position: { lat: number; lon: number; accuracy: number | null } | null
				message: string | null
			}>
	  }

const page = readFileSync(join(__dirname, '../../../../universal-link/s.html'), 'utf8')
const source = page.slice(
	page.indexOf('// faufil:sms-decoder'),
	page.indexOf('// /faufil:sms-decoder'),
)
const readSmsLink = new Function(`${source}; return readSmsLink`)() as (hash: string) => Read

const OPERATION = '0b6c2a8e-4b8a-4a5e-9a37-2f0d6c1b5e11'
const KEY = new Uint8Array(32)
const AT = new Date('2026-12-28T15:08:00Z')
const hashOf = (link: string) => link.slice(link.indexOf('#'))

describe('the decoder of universal-link/s.html', () => {
	it('reads what the App Terrain writes, SOS first', () => {
		const link = buildSmsRecordsLink(OPERATION, [
			encodeSmsRecord(
				{ userId: 'u', assetId: 'a', at: AT, message: 'On sent la fumée' },
				OPERATION,
				KEY,
			),
			encodeSmsRecord(
				{
					userId: 'u',
					assetId: 'a',
					at: AT,
					position: { lat: 44.73912, lon: 5.4221, accuracyMeters: 8 },
					sosAttemptId: 'attempt',
				},
				OPERATION,
				KEY,
			),
			encodeSmsRecord(
				{
					userId: 'v',
					assetId: 'b',
					at: AT,
					position: { lat: -33.5, lon: -70.25, accuracyMeters: null },
				},
				OPERATION,
				KEY,
			),
		])
		expect(readSmsLink(hashOf(link))).toEqual({
			ok: true,
			records: [
				{
					kind: 'sos',
					at: AT,
					position: { lat: 44.73912, lon: 5.4221, accuracy: 8 },
					message: null,
				},
				{
					kind: 'position',
					at: AT,
					position: { lat: -33.5, lon: -70.25, accuracy: null },
					message: null,
				},
				{ kind: 'message', at: AT, position: null, message: 'On sent la fumée' },
			],
		})
	})

	it('refuses a damaged or cut link', () => {
		const link = buildSmsRecordsLink(OPERATION, [
			encodeSmsRecord({ userId: 'u', assetId: 'a', at: AT, message: 'RAS' }, OPERATION, KEY),
		])
		expect(readSmsLink(`${hashOf(link).slice(0, -4)}AAAA`)).toEqual({
			ok: false,
			reason: 'corrupt',
		})
		expect(readSmsLink(hashOf(link).slice(0, 12))).toEqual({ ok: false, reason: 'corrupt' })
		expect(readSmsLink('')).toEqual({ ok: false, reason: 'corrupt' })
	})
})
