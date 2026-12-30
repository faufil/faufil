import { describe, expect, it } from 'vitest'

import captured from '../fixtures/traccar-forward-teltonika.json'
import { connectorTypeDefinition } from './index'
import { readTraccarReadings } from './traccar'

// What a real Traccar 6.18.1 sent for a simulated Teltonika box (fictional IMEI).
const body = captured.body
type Position = Record<string, unknown>
const withPosition = (changes: Position) => ({
	...body,
	position: { ...body.position, ...changes },
})

describe('the traccar type', () => {
	it('is in the catalog with a 300 s interval and its own translation', () => {
		const definition = connectorTypeDefinition('traccar')
		expect(definition?.defaultReportIntervalSeconds).toBe(300)
		expect(definition?.readReadings).toBe(readTraccarReadings)
	})

	it('reads the message a real Traccar forwards', () => {
		expect(readTraccarReadings(body)).toEqual([
			{
				deviceId: '123456789012345',
				deviceName: '123456789012345',
				lat: 48.8566,
				lon: 2.3522,
				accuracy: null,
				heading: 90,
				speed: expect.closeTo(3.3333, 3),
				batteryLevel: null,
				capturedAt: new Date('2026-12-29T14:01:41.727Z'),
			},
		])
	})

	it('turns 10 knots into 5.14 m/s', () => {
		const [reading] = readTraccarReadings(withPosition({ speed: 10 })) ?? []
		expect(reading?.speed).toBeCloseTo(5.14, 2)
	})

	it('keeps a precision Traccar gives and a rounded battery percentage', () => {
		const [reading] =
			readTraccarReadings(
				withPosition({ accuracy: 12.5, attributes: { batteryLevel: 87.6, battery: 4.1 } }),
			) ?? []
		expect(reading?.accuracy).toBe(12.5)
		expect(reading?.batteryLevel).toBe(88)
	})

	it('ignores a voltage and a battery out of range, keeping the position', () => {
		for (const attributes of [{ battery: 12.4 }, { batteryLevel: 140 }, { batteryLevel: 'x' }]) {
			const [reading] = readTraccarReadings(withPosition({ attributes })) ?? []
			expect(reading).not.toBeNull()
			expect(reading?.batteryLevel).toBeNull()
		}
	})

	it('marks a repeated old position invalid', () => {
		expect(readTraccarReadings(withPosition({ valid: false }))).toEqual([null])
		expect(readTraccarReadings(withPosition({ outdated: true }))).toEqual([null])
	})

	it('keeps neither the phone nor the contact of the device', () => {
		const [reading] =
			readTraccarReadings({
				...body,
				device: { ...body.device, phone: '+33600000000', contact: 'Jeanne' },
			}) ?? []
		expect(JSON.stringify(reading)).not.toMatch(/33600000000|Jeanne/)
	})

	it('falls back to no name when the device has none', () => {
		const [reading] = readTraccarReadings({ ...body, device: { uniqueId: 'abc', name: ' ' } }) ?? []
		expect(reading?.deviceName).toBeNull()
	})

	it('marks a position out of bounds invalid', () => {
		for (const changes of [
			{ latitude: 91 },
			{ course: 400 },
			{ speed: 500 },
			{ fixTime: 'hier' },
			{ fixTime: '2099-01-01T00:00:00Z' },
		]) {
			expect(readTraccarReadings(withPosition(changes))).toEqual([null])
		}
		expect(readTraccarReadings({ ...body, device: { uniqueId: ' ' } })).toEqual([null])
	})

	it('refuses a body that is not a Traccar message', () => {
		for (const wrong of [null, 'x', [], {}, { position: body.position }, { readings: [] }]) {
			expect(readTraccarReadings(wrong)).toBeNull()
		}
	})
})
