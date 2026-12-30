import { describe, expect, it } from 'vitest'

import { connectorTypeDefinition } from './index'
import { MAX_READINGS_PER_CALL, readGenericReadings } from './readings'

const capturedAt = '2026-12-28T10:00:00+01:00'
const valid = { deviceId: '860000000000001', lat: 44.75, lon: 5.37, capturedAt }

describe('the common format', () => {
	it('is the translation of the generic type', () => {
		expect(connectorTypeDefinition('generic')?.readReadings).toBe(readGenericReadings)
	})

	it('reads the required fields and leaves the optional ones null', () => {
		expect(readGenericReadings({ readings: [valid] })).toEqual([
			{
				deviceId: valid.deviceId,
				deviceName: null,
				lat: 44.75,
				lon: 5.37,
				accuracy: null,
				heading: null,
				speed: null,
				batteryLevel: null,
				capturedAt: new Date('2026-12-28T09:00:00Z'),
			},
		])
	})

	it('accepts altitude without keeping it', () => {
		const [reading] = readGenericReadings({ readings: [{ ...valid, altitude: 1200 }] }) ?? []
		expect(reading).not.toBeNull()
		expect(reading).not.toHaveProperty('altitude')
	})

	it('marks a reading out of bounds invalid without refusing the others', () => {
		const out = [
			{ ...valid, lat: 91 },
			{ ...valid, heading: 361 },
			{ ...valid, speed: -1 },
			{ ...valid, accuracy: 0 },
			{ ...valid, batteryLevel: 101 },
			{ ...valid, capturedAt: '2099-01-01T00:00:00Z' },
			{ ...valid, capturedAt: 'hier' },
			{ ...valid, deviceId: ' ' },
			'pas un relevé',
		]
		const read = readGenericReadings({ readings: [valid, ...out] })
		expect(read?.[0]).not.toBeNull()
		expect(read?.slice(1)).toEqual(out.map(() => null))
	})

	it('refuses a body that is not 1 to 200 readings', () => {
		const lot = (length: number) => ({ readings: Array.from({ length }, () => valid) })
		for (const body of [
			null,
			'x',
			[],
			{},
			{ readings: {} },
			lot(0),
			lot(MAX_READINGS_PER_CALL + 1),
		]) {
			expect(readGenericReadings(body)).toBeNull()
		}
		expect(readGenericReadings(lot(MAX_READINGS_PER_CALL))).toHaveLength(MAX_READINGS_PER_CALL)
	})
})
