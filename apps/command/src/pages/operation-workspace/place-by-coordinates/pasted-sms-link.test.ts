import { buildSmsPlaceLink, buildSmsRecordsLink, encodeSmsRecord } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { pastedSmsHash } from './pasted-sms-link'

const OPERATION = '0b6c2a8e-4b8a-4a5e-9a37-2f0d6c1b5e11'
const record = encodeSmsRecord(
	{ userId: 'u1', assetId: 'a1', at: new Date('2026-12-28T15:08:00Z'), message: 'RAS' },
	OPERATION,
	new Uint8Array(32),
)

// « Placer par coordonnées » sends a pasted Faufil SMS to the `/sms` page.
describe('pastedSmsHash', () => {
	it('finds the records link in a whole SMS, even wrapped over two lines', () => {
		const link = buildSmsRecordsLink(OPERATION, [record])
		const hash = link.slice(link.indexOf('#') + 1)
		const sms = `Faufil, Patrouille: RAS\n${link.slice(0, 40)}\n${link.slice(40)}`
		expect(pastedSmsHash(sms)).toBe(hash)
	})

	it('leaves plain coordinates, a place link and a damaged link to the coordinates', () => {
		expect(pastedSmsHash('44.73912, 5.42210')).toBeNull()
		const place = buildSmsPlaceLink(OPERATION, {
			kind: 'poi',
			id: 'p1',
			name: 'PMA',
			at: new Date('2026-12-28T15:08:00Z'),
			lat: 44.7,
			lon: 5.4,
		})
		expect(pastedSmsHash(place)).toBeNull()
		const link = buildSmsRecordsLink(OPERATION, [record])
		expect(pastedSmsHash(`${link.slice(0, -4)}AAAA`)).toBeNull()
	})
})
