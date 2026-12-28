import type { RouteGeometry } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import {
	type DiscoveredFake,
	type FakeState,
	type ManualPlacement,
	applyManualOverride,
	reconcileTrackerStates,
	seedState,
	stepState,
} from './fake-positions-driver'

function discovered(overrides: Partial<DiscoveredFake> = {}): DiscoveredFake {
	return {
		trackerId: 't1',
		operationId: 'op1',
		assetId: 'a1',
		secret: 's1',
		spawnLat: 45.75,
		spawnLon: 4.85,
		...overrides,
	}
}

describe('seedState', () => {
	it('seeds position from the provisioned spawn point', () => {
		const state = seedState(discovered({ spawnLat: 45.76, spawnLon: 4.86 }))
		expect(state.lat).toBe(45.76)
		expect(state.lon).toBe(4.86)
		expect(state.spawn).toEqual({ lat: 45.76, lon: 4.86 })
		expect(state.battery).toBe(100)
		expect(state.lastReportedAt).toBe(0)
	})

	it('falls back to (0,0) for a spawn-less tracker', () => {
		const state = seedState(discovered({ spawnLat: null, spawnLon: null }))
		expect(state.lat).toBe(0)
		expect(state.lon).toBe(0)
	})
})

describe('applyManualOverride (operator drag of a fake)', () => {
	function placement(overrides: Partial<ManualPlacement> = {}): ManualPlacement {
		return { lat: 46.0, lon: 5.0, accuracy: null, updatedAtMs: 1000, ...overrides }
	}
	// A state that last reported at t=500, so a placement at t=1000 is "fresher".
	function reportedState(): FakeState {
		const state = seedState(discovered({ spawnLat: 45.75, spawnLon: 4.85 }))
		state.lastReportedAt = 500
		return state
	}

	it('adopts a fresh manual placement (accuracy null, newer than last report)', () => {
		const state = reportedState()
		expect(applyManualOverride(state, placement({ lat: 46.0, lon: 5.0 }))).toBe(true)
		expect(state.lat).toBe(46.0)
		expect(state.lon).toBe(5.0)
	})

	it('ignores a driver-written placement (non-null accuracy)', () => {
		const state = reportedState()
		const before = { lat: state.lat, lon: state.lon }
		expect(applyManualOverride(state, placement({ accuracy: 8, updatedAtMs: 2000 }))).toBe(false)
		expect(state.lat).toBe(before.lat)
		expect(state.lon).toBe(before.lon)
	})

	it('ignores a manual placement not newer than the last report (stale)', () => {
		const state = reportedState() // lastReportedAt = 500
		expect(applyManualOverride(state, placement({ updatedAtMs: 500 }))).toBe(false)
		expect(applyManualOverride(state, placement({ updatedAtMs: 400 }))).toBe(false)
	})

	it('ignores a missing placement (no current row for the Asset)', () => {
		expect(applyManualOverride(reportedState(), undefined)).toBe(false)
	})

	it('leaves spawn and heading untouched — the drag is not a new wander anchor (US4/US11)', () => {
		const state = reportedState()
		const spawnBefore = { ...state.spawn }
		const headingBefore = state.heading
		applyManualOverride(state, placement({ lat: 48.0, lon: 9.0 }))
		expect(state.spawn).toEqual(spawnBefore)
		expect(state.heading).toBe(headingBefore)
	})

	it('applies a small drag just as reliably as a large one (US10)', () => {
		const state = reportedState()
		const tinyLat = state.lat + 0.00002 // a few metres
		expect(applyManualOverride(state, placement({ lat: tinyLat, lon: state.lon }))).toBe(true)
		expect(state.lat).toBe(tinyLat)
	})

	it('re-applies each successive drag once the state has re-reported (US6)', () => {
		const state = reportedState()
		applyManualOverride(state, placement({ lat: 46.0, lon: 5.0, updatedAtMs: 1000 }))
		// The driver reports the override, stamping a new lastReportedAt…
		state.lastReportedAt = 1500
		// …then a second, later drag still sticks.
		expect(applyManualOverride(state, placement({ lat: 47.0, lon: 6.0, updatedAtMs: 2000 }))).toBe(
			true,
		)
		expect(state.lat).toBe(47.0)
		expect(state.lon).toBe(6.0)
	})
})

describe('reconcileTrackerStates (periodic re-discovery)', () => {
	it('seeds newly-appeared trackers', () => {
		const next = reconcileTrackerStates(new Map(), [discovered({ trackerId: 't1' })])
		expect(next.has('t1')).toBe(true)
		expect(next.size).toBe(1)
	})

	it('preserves the accumulated position of a still-present tracker (never resets to spawn)', () => {
		const prev = new Map<string, FakeState>()
		const moved = seedState(discovered({ trackerId: 't1' }))
		moved.lat = 45.9 // it has driven away from spawn since it was seeded
		moved.lon = 5.0
		prev.set('t1', moved)

		const next = reconcileTrackerStates(prev, [discovered({ trackerId: 't1' })])
		expect(next.get('t1')?.lat).toBe(45.9)
		expect(next.get('t1')?.lon).toBe(5.0)
		// Same object kept, not a fresh reseed.
		expect(next.get('t1')).toBe(moved)
	})

	it('drops a tracker that disappeared (deleted / operation closed out of discovery)', () => {
		const prev = new Map<string, FakeState>([
			['t1', seedState(discovered({ trackerId: 't1' }))],
			['t2', seedState(discovered({ trackerId: 't2' }))],
		])
		const next = reconcileTrackerStates(prev, [discovered({ trackerId: 't1' })])
		expect(next.has('t1')).toBe(true)
		expect(next.has('t2')).toBe(false)
	})

	it('adds a new exercise while keeping the running one, in one reconcile', () => {
		const prev = new Map<string, FakeState>([['t1', seedState(discovered({ trackerId: 't1' }))]])
		const next = reconcileTrackerStates(prev, [
			discovered({ trackerId: 't1' }),
			discovered({ trackerId: 't2', operationId: 'op2' }),
		])
		expect([...next.keys()].sort()).toEqual(['t1', 't2'])
	})
})

describe('stepState', () => {
	const params = { stepMeters: 55, speedMs: 3.3, wanderRadiusMeters: 2000 }
	// A short, roughly-north straight route (~111m per 0.001° lat).
	const route: RouteGeometry = {
		type: 'LineString',
		coordinates: [
			[4.85, 45.75],
			[4.85, 45.751],
		],
	}

	it('advances along the assigned route and reports the cruising speed', () => {
		const state = seedState(discovered({ spawnLat: 45.75, spawnLon: 4.85 }))
		const speed = stepState(state, route, params)
		expect(speed).toBe(params.speedMs)
		expect(state.lat).toBeGreaterThan(45.75)
	})

	it('holds at the destination and reports speed 0 once arrived', () => {
		const state = seedState(discovered({ spawnLat: 45.75, spawnLon: 4.85 }))
		// A step far longer than the whole route → arrival.
		const speed = stepState(state, route, { ...params, stepMeters: 5000 })
		expect(speed).toBe(0)
	})

	it('wanders within the spawn bound when no route is assigned, and drains battery', () => {
		const state = seedState(discovered({ spawnLat: 45.75, spawnLon: 4.85 }))
		const before = { lat: state.lat, lon: state.lon, battery: state.battery }
		stepState(state, undefined, params)
		// It moved somewhere, and the battery ticked down.
		expect(state.lat !== before.lat || state.lon !== before.lon).toBe(true)
		expect(state.battery).toBeLessThan(before.battery)
	})
})
