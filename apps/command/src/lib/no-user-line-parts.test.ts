import { describe, expect, it } from 'vitest'

import type { DispatchProgress } from './dispatch-progress'
import { lineParts } from './no-user-line-parts'

const MIN = 60_000
const NOW = Date.parse('2026-12-20T12:00:00Z')
const ago = (minutes: number) => new Date(NOW - minutes * MIN)

const destination: DispatchProgress = {
	poiName: 'Point d’écoute 1',
	kind: 'poi',
	distanceMeters: 1200,
	durationSeconds: 480,
	approximate: false,
	arrivedAt: ago(12),
}

describe('lineParts', () => {
	const base = { lowestBattery: null, now: NOW, noUser: true, destination: null }
	const kinds = (input: Parameters<typeof lineParts>[0]) => lineParts(input).map((p) => p.kind)

	it('says « Sans utilisateur » with or without a position', () => {
		expect(lineParts({ ...base, statusCode: 'available', lastCapturedAt: undefined })).toEqual([
			{ kind: 'noUser' },
		])
		expect(lineParts({ ...base, statusCode: 'available', lastCapturedAt: ago(0) })).toEqual([
			{ kind: 'noUser' },
		])
	})

	it('keeps « Vu il y a » after it once the position is old', () => {
		expect(lineParts({ ...base, statusCode: 'active', lastCapturedAt: ago(30) })).toEqual([
			{ kind: 'noUser' },
			{ kind: 'lastSeen', tone: 'warning', since: ago(30) },
		])
	})

	it('gives way to a destination, which keeps the line', () => {
		const sent = { ...base, destination, lastCapturedAt: ago(0) }
		expect(kinds({ ...sent, statusCode: 'en_route' })).toEqual(['destination'])
		expect(kinds({ ...sent, statusCode: 'active' })).toEqual(['onSite'])
	})

	it('drops « Jamais vu » for an Indisponible or Hors service Moyen never located', () => {
		expect(kinds({ ...base, statusCode: 'out_of_service', lastCapturedAt: undefined })).toEqual([
			'noUser',
		])
		expect(kinds({ ...base, statusCode: 'unavailable', lastCapturedAt: ago(200) })).toEqual([
			'noUser',
			'lastSeen',
		])
	})

	it('changes nothing for a Moyen with someone assigned', () => {
		expect(
			kinds({ ...base, noUser: false, statusCode: 'available', lastCapturedAt: ago(0) }),
		).toEqual([])
	})
})
