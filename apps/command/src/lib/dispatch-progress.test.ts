import { describe, expect, it } from 'vitest'

import { computeDispatchProgress } from './dispatch-progress'

const assignment = { id: 'assignment-1', poiId: 'poi-1', targetAssetId: null }

const destination = {
	name: 'Poste de secours',
	kind: 'poi' as const,
	position: { lat: 45, lon: 5 },
}

describe('computeDispatchProgress', () => {
	it('is null when the destination cannot be resolved', () => {
		expect(
			computeDispatchProgress({
				assignment,
				route: { status: 'ok', distanceMeters: 500, durationSeconds: 120 },
				position: { lat: 45.001, lon: 5 },
				destination: undefined,
			}),
		).toBeNull()
	})

	it('uses the route distance and ETA when the route is ok', () => {
		expect(
			computeDispatchProgress({
				assignment,
				route: { status: 'ok', distanceMeters: 500, durationSeconds: 120 },
				position: { lat: 45.001, lon: 5 },
				destination,
			}),
		).toMatchObject({
			poiName: 'Poste de secours',
			distanceMeters: 500,
			durationSeconds: 120,
			approximate: false,
		})
	})

	it.each([
		['no route', undefined],
		['a failed route', { status: 'unavailable', distanceMeters: null, durationSeconds: null }],
	])('falls back to the straight line, without an ETA, with %s', (_label, route) => {
		const result = computeDispatchProgress({
			assignment,
			route,
			position: { lat: 45.001, lon: 5 },
			destination,
		})
		expect(result?.approximate).toBe(true)
		expect(result?.durationSeconds).toBeNull()
		expect(result?.distanceMeters).toBeGreaterThan(100)
		expect(result?.distanceMeters).toBeLessThan(120)
	})

	it('has no distance at all without a route or a position', () => {
		expect(
			computeDispatchProgress({ assignment, route: undefined, position: undefined, destination }),
		).toMatchObject({ distanceMeters: null, approximate: false })
	})

	it('carries the arrival time of the Dépêche', () => {
		const result = computeDispatchProgress({
			assignment: { ...assignment, arrivedAt: '2026-12-20T11:48:00Z' },
			route: undefined,
			position: undefined,
			destination,
		})
		expect(result?.arrivedAt?.toISOString()).toBe('2026-12-20T11:48:00.000Z')
	})
})
