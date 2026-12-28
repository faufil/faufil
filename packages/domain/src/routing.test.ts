import { describe, expect, it } from 'vitest'

import { toOrsProfile } from './routing'

describe('toOrsProfile', () => {
	it('maps pedestrian to the ORS foot-walking profile', () => {
		expect(toOrsProfile('pedestrian')).toBe('foot-walking')
	})

	it('maps vehicle to the ORS driving-car profile', () => {
		expect(toOrsProfile('vehicle')).toBe('driving-car')
	})

	it('maps heavy_vehicle to the ORS driving-hgv profile', () => {
		expect(toOrsProfile('heavy_vehicle')).toBe('driving-hgv')
	})

	it('has no road-graph equivalent for nautical', () => {
		expect(toOrsProfile('nautical')).toBeNull()
	})

	it('has no road-graph equivalent for aerial', () => {
		expect(toOrsProfile('aerial')).toBeNull()
	})
})
