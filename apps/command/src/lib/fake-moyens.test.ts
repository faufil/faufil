import { describe, expect, it } from 'vitest'

import { canManageFakeMoyens, parseSpawnForm } from './fake-moyens'

// True only on an open TRAINING operation for a manager, never on a closed one.
describe('canManageFakeMoyens', () => {
	it.each([
		['TRAINING', 'ACTIVE', true, true],
		['REAL', 'ACTIVE', true, false],
		['TRAINING', 'ACTIVE', false, false],
		['TRAINING', 'CLOSED', true, false],
	])('%s %s, manager %s: %s', (type, status, manager, expected) => {
		expect(canManageFakeMoyens({ type, status }, manager)).toBe(expected)
	})
})

describe('parseSpawnForm', () => {
	const valid = { count: '5', center: { lat: 48.85, lon: 2.35 }, radiusMeters: '1000' }

	it('parses a valid form', () => {
		expect(parseSpawnForm(valid)).toEqual({
			ok: true,
			value: { count: 5, centerLat: 48.85, centerLon: 2.35, radiusMeters: 1000 },
		})
	})

	it('rejects a non-integer / out-of-range count', () => {
		expect(parseSpawnForm({ ...valid, count: '0' })).toMatchObject({ ok: false, error: 'count' })
		expect(parseSpawnForm({ ...valid, count: '51' })).toMatchObject({ ok: false, error: 'count' })
		expect(parseSpawnForm({ ...valid, count: '2.5' })).toMatchObject({ ok: false, error: 'count' })
	})

	it('rejects an out-of-range centre', () => {
		const outOfRange = { ...valid, center: { lat: 120, lon: 2.35 } }
		expect(parseSpawnForm(outOfRange)).toMatchObject({ ok: false, error: 'center' })
		expect(parseSpawnForm({ ...valid, center: null })).toMatchObject({
			ok: false,
			error: 'center',
		})
	})

	it('rejects a non-positive or too-large radius', () => {
		expect(parseSpawnForm({ ...valid, radiusMeters: '0' })).toMatchObject({
			ok: false,
			error: 'radius',
		})
		expect(parseSpawnForm({ ...valid, radiusMeters: '60000' })).toMatchObject({
			ok: false,
			error: 'radius',
		})
	})
})
