import { describe, expect, it } from 'vitest'

import { messageLocationCell } from './message-location-cell'

const self = { kind: 'self' as const, id: null, name: null, icon: null }

describe('messageLocationCell', () => {
	it('writes « Ma position » with the coordinates the author sent', () => {
		const placed = { ...self, lat: 44.1234, lon: 5.4321, positionAt: '2026-12-28T10:00:00.000Z' }
		expect(messageLocationCell(placed, null)).toBe('Ma position (44.12340, 5.43210)')
	})

	it('writes « Ma position » alone when Pause dropped its coordinates', () => {
		const paused = { ...self, lat: null, lon: null, positionAt: null }
		expect(messageLocationCell(paused, null)).toBe('Ma position')
	})
})
