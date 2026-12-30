import { describe, expect, it } from 'vitest'

import {
	DUTY_CYCLE_LIMIT_MS,
	DUTY_CYCLE_WINDOW_MS,
	airtimeFreeAt,
	airtimeMs,
	airtimeUsedMs,
	channelDataAirtimeMs,
} from './airtime'

const lorawan = (spreadingFactor: number) => ({
	bandwidthHz: 125_000,
	spreadingFactor,
	codingRate: 5,
	preambleSymbols: 8,
})

describe('airtime', () => {
	// Values published by The Things Network's LoRaWAN airtime calculator, from Semtech's formula.
	it('matches the published values at 125 kHz, coding rate 4/5', () => {
		expect(airtimeMs(13, lorawan(7))).toBeCloseTo(46.336, 3)
		expect(airtimeMs(64, lorawan(7))).toBeCloseTo(118.016, 3)
		// SF12 turns on the low data rate optimisation.
		expect(airtimeMs(13, lorawan(12))).toBeCloseTo(1155.072, 3)
	})

	it('keeps a position under a second on our networks', () => {
		const team = channelDataAirtimeMs(40, 'team')
		expect(team).toBeGreaterThan(400)
		expect(team).toBeLessThan(1000)
		expect(channelDataAirtimeMs(40, 'public')).toBeCloseTo(team)
		expect(channelDataAirtimeMs(165, 'team')).toBeGreaterThan(team)
	})
})

describe('the 10 % over an hour', () => {
	const hour = DUTY_CYCLE_WINDOW_MS

	it('counts only the last hour', () => {
		const uses = [
			{ at: 0, ms: 1000 },
			{ at: hour / 2, ms: 2000 },
		]
		expect(airtimeUsedMs(uses, hour / 2)).toBe(3000)
		expect(airtimeUsedMs(uses, hour)).toBe(2000)
	})

	it('says when there is room again', () => {
		const uses = [
			{ at: 0, ms: DUTY_CYCLE_LIMIT_MS / 2 },
			{ at: 1000, ms: DUTY_CYCLE_LIMIT_MS / 2 },
		]
		expect(airtimeFreeAt(uses, 2000, 0)).toBe(2000)
		expect(airtimeFreeAt(uses, 2000, 500)).toBe(hour)
		expect(airtimeFreeAt([], 2000, 500)).toBe(2000)
	})
})
