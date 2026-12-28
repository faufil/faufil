import type { Alert } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { formatPosition } from './alert-position-text'

const position = (lastCapturedAt: Date | null) =>
	({
		lastLat: 45.123456,
		lastLon: 5.654321,
		lastCapturedAt,
		lastBatteryLevel: 42,
	}) as Alert

// The last position's capture time reads in Paris time, not raw ISO.
describe('formatPosition', () => {
	it('writes the capture hour in Paris time', () => {
		const writtenAt = new Date('2026-12-22T18:20:00Z')
		expect(formatPosition(position(new Date('2026-12-22T18:18:30Z')), writtenAt)).toBe(
			'dernière position 45.12346, 5.65432 (relevée à 19:18), batterie 42 %',
		)
	})

	it('adds the date when the capture is from another day', () => {
		const writtenAt = new Date('2026-12-23T07:00:00Z')
		expect(formatPosition(position(new Date('2026-12-22T18:18:00Z')), writtenAt)).toContain(
			'(relevée à 22/12/2026 à 19:18)',
		)
	})

	it('keeps the text unchanged without a position', () => {
		expect(formatPosition({ ...position(null), lastLat: null, lastLon: null } as Alert)).toBe(
			'dernière position inconnue',
		)
	})
})
