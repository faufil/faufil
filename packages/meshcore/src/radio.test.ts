import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { estimateBatteryPercent } from './battery'
import { REGION_KEYS, compareRadio, radioFor, regionKey } from './radio'

const radio = {
	frequencyKhz: 869525,
	bandwidthHz: 250000,
	spreadingFactor: 11,
	codingRate: 5,
	relay: false,
}

describe('networks', () => {
	it('writes all five team settings, whatever the beacon had', () => {
		const team = radioFor('team')
		expect(team).toEqual({
			frequencyKhz: 869495,
			bandwidthHz: 62500,
			spreadingFactor: 8,
			codingRate: 8,
			relay: true,
		})
		expect(compareRadio(radio, team)).toEqual([
			{ setting: 'frequencyKhz', from: 869525, to: 869495 },
			{ setting: 'bandwidthHz', from: 250000, to: 62500 },
			{ setting: 'spreadingFactor', from: 11, to: 8 },
			{ setting: 'codingRate', from: 5, to: 8 },
			{ setting: 'relay', from: false, to: true },
		])
	})

	it('finds nothing to change on a beacon already set', () => {
		expect(compareRadio(radio, { ...radio })).toEqual([])
	})

	it('derives each region key from SHA-256 of #name', () => {
		for (const [name, key] of Object.entries(REGION_KEYS)) {
			const expected = createHash('sha256').update(`#${name}`).digest().subarray(0, 16)
			expect(Array.from(key)).toEqual(Array.from(expected))
		}
		expect(regionKey(null)).toBeNull()
		expect(() => regionKey('zz')).toThrow(RangeError)
	})
})

describe('battery', () => {
	it.each([
		[4300, 100],
		[4200, 100],
		[3850, 58],
		[3800, 50],
		[3300, 0],
		[3000, 0],
	])('estimates %i mV as %i %%', (millivolts, percent) => {
		expect(estimateBatteryPercent(millivolts)).toBe(percent)
	})
})
