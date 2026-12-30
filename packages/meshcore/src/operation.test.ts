import { describe, expect, it } from 'vitest'

import { NETWORKS, operationNetwork, positionIntervalFor } from './index'

describe('operationNetwork', () => {
	it('gives « Entre nos balises » on 869.495 MHz, relaying, without region', () => {
		const own = operationNetwork('own')
		expect(own.radio).toEqual({
			frequencyKhz: 869_495,
			bandwidthHz: 62_500,
			spreadingFactor: 8,
			codingRate: 8,
			relay: true,
		})
		expect(own.region).toBeNull()
	})

	it('gives the public network on 869.618 MHz, relay off, region fr', () => {
		const pub = operationNetwork('public')
		expect(pub.radio.frequencyKhz).toBe(869_618)
		expect(pub.radio.relay).toBe(false)
		expect(pub.region).toBe('fr')
	})

	it('returns a copy, never the shared table', () => {
		operationNetwork('own').radio.relay = false
		expect(NETWORKS.team.radio.relay).toBe(true)
	})
})

describe('positionIntervalFor', () => {
	it('keeps the configured rhythm on our own network', () => {
		expect(positionIntervalFor('own', 300)).toBe(300)
		expect(positionIntervalFor('own', 120)).toBe(120)
	})

	it('never goes under 2 minutes', () => {
		expect(positionIntervalFor('own', 30)).toBe(120)
	})

	it('waits at least 15 minutes on the public network', () => {
		expect(positionIntervalFor('public', 300)).toBe(900)
		expect(positionIntervalFor('public', 1800)).toBe(1800)
	})
})
