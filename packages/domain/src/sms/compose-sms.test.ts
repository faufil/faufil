import { describe, expect, it } from 'vitest'
import { utf8Encode } from './bytes'
import { type SmsRelayedRecord, composeSms } from './compose-sms'
import {
	type SmsRecordInput,
	buildSmsRecordsLink,
	encodeSmsRecord,
	parseSmsRecordsLink,
} from './sms-record'
import { isGsmText, smsPartCount, toSmsText } from './sms-text'

describe('toSmsText', () => {
	it.each([
		['Binôme Laval', 'Binome Laval'],
		['Cœur, Œil', 'Coeur, OEil'],
		['L’équipe « Nord » – 3…', 'L\'équipe " Nord " - 3...'],
		['Feu 🔥 maîtrisé 👍', 'Feu  maitrisé '],
		['Façade', 'Facade'],
		['Relevé à 15:08', 'Relevé à 15:08'],
		['Łódź, Ærø', 'Lodz, Ærø'],
		['日本', ''],
	])('%j gives %j', (text, sms) => {
		expect(toSmsText(text)).toBe(sms)
		expect(isGsmText(toSmsText(text))).toBe(true)
	})
})

describe('smsPartCount', () => {
	it.each([
		['x'.repeat(160), 1],
		['x'.repeat(161), 2],
		['x'.repeat(306), 2],
		['x'.repeat(307), 3],
		['ô'.repeat(70), 1],
		['ô'.repeat(71), 2],
		['ô'.repeat(135), 3],
	])('%#: %i', (text, parts) => {
		expect(smsPartCount(text)).toBe(parts)
	})

	it('shows why accents matter: one ô turns 2 SMS into 5 (taille-lien.py)', () => {
		const text = `${'x'.repeat(270)}`
		expect(smsPartCount(text)).toBe(2)
		expect(smsPartCount(`ô${text.slice(1)}`)).toBe(5)
	})
})

const OPERATION = 'op-1'
const AT = new Date('2026-12-25T15:12:00Z')
const own = (message?: string) => ({
	input: {
		userId: 'person-sacha',
		assetId: 'asset-valcroissant',
		at: AT,
		position: { lat: 44.73912, lon: 5.4221, accuracyMeters: 8 },
		message,
	},
	key: utf8Encode('cle Sacha'),
	text: (m: string) => `Patrouille Valcroissant, 15:12${m ? `\n${m}` : ''}`,
})

let counter = 0
function relayed(input: Partial<SmsRecordInput>, line = 'Binôme Laval, 15:08'): SmsRelayedRecord {
	counter += 1
	const full: SmsRecordInput = {
		userId: `person-${counter}`,
		assetId: 'asset-laval',
		at: new Date('2026-12-25T15:08:00Z'),
		position: { lat: 44.6824, lon: 5.4513, accuracyMeters: 5 },
		...input,
	}
	const bytes = encodeSmsRecord(full, OPERATION, utf8Encode(`cle ${full.userId}`))
	const parsed = parseSmsRecordsLink(buildSmsRecordsLink(OPERATION, [bytes]))
	if (!parsed.ok || !parsed.records[0]) throw new Error('bad record')
	return { record: parsed.records[0], line: `+ ${line}` }
}

describe('composeSms', () => {
	it('writes the text without accents, then the link, and keeps the message intact in the link', () => {
		const composed = composeSms({
			operationId: OPERATION,
			own: own('On a trouvé le blessé, côté nord.'),
		})
		if (!composed.ok) throw new Error(composed.reason)
		expect(composed.text).toMatch(
			/^Patrouille Valcroissant, 15:12\nOn a trouvé le blessé, coté nord\.\n\nhttps:\/\/field\.faufil\.org\/s#/,
		)
		expect(isGsmText(composed.text)).toBe(true)
		const link = composed.text.split('\n').at(-1) ?? ''
		const parsed = parseSmsRecordsLink(link)
		expect(parsed.ok && parsed.records[0]?.message).toBe('On a trouvé le blessé, côté nord.')
		expect(composed.parts).toBe(2)
	})

	it('keeps SOS first, then the most recent positions, then messages, within 3 SMS', () => {
		const sos = relayed({ sosAttemptId: 'a1', at: new Date('2026-12-25T15:00:00Z') }, 'SOS Marion')
		const oldPosition = relayed({ at: new Date('2026-12-25T15:01:00Z') }, 'Old')
		const recentPosition = relayed({ at: new Date('2026-12-25T15:09:00Z') }, 'Recent')
		const message = relayed({ message: 'm'.repeat(120) }, 'Message')
		const composed = composeSms({
			operationId: OPERATION,
			own: own(),
			relayed: [message, oldPosition, sos, recentPosition],
		})
		if (!composed.ok) throw new Error(composed.reason)
		expect(composed.kept.map((item) => item.line)).toEqual([
			'+ SOS Marion',
			'+ Recent',
			'+ Old',
			'+ Message',
		])
		expect(composed.parts).toBeLessThanOrEqual(3)

		const many = Array.from({ length: 20 }, (_, i) =>
			relayed({ at: new Date(AT.getTime() - i * 60_000) }, `P${i}`),
		)
		const full = composeSms({
			operationId: OPERATION,
			own: own(),
			relayed: [message, ...many, sos],
		})
		if (!full.ok) throw new Error(full.reason)
		expect(full.parts).toBe(3)
		expect(full.kept[0]?.line).toBe('+ SOS Marion')
		expect(full.kept.slice(1, 4).map((item) => item.line)).toEqual(['+ P0', '+ P1', '+ P2'])
		expect(full.dropped).toContain(message)
		expect(full.kept.length + full.dropped.length).toBe(22)
	})

	it('relays one position per person, the most recent', () => {
		const later = relayed(
			{ userId: 'person-marion', at: new Date('2026-12-25T15:10:00Z') },
			'later',
		)
		const earlier = relayed(
			{ userId: 'person-marion', at: new Date('2026-12-25T15:02:00Z') },
			'earlier',
		)
		const composed = composeSms({
			operationId: OPERATION,
			own: own(),
			relayed: [earlier, later, later],
		})
		if (!composed.ok) throw new Error(composed.reason)
		expect(composed.kept).toEqual([later])
		expect(composed.dropped).toHaveLength(2)
	})

	it('refuses a message too long for 3 SMS, with the length that fits', () => {
		const composed = composeSms({ operationId: OPERATION, own: own('x'.repeat(400)) })
		expect(composed.ok).toBe(false)
		if (composed.ok) return
		expect(composed.maxMessageLength).toBeGreaterThan(100)
		expect(composed.maxMessageLength).toBeLessThan(255)
		const fits = composeSms({
			operationId: OPERATION,
			own: own('x'.repeat(composed.maxMessageLength)),
		})
		expect(fits.ok && fits.parts).toBe(3)
		expect(
			composeSms({ operationId: OPERATION, own: own('x'.repeat(composed.maxMessageLength + 1)) })
				.ok,
		).toBe(false)
	})
})
