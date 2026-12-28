import { describe, expect, it } from 'vitest'

import {
	DISPATCHED_ASSET_DEVIATION_COOLDOWN_MS,
	DISPATCHED_ASSET_DEVIATION_THRESHOLD_METERS,
	TARGET_ASSET_DEVIATION_THRESHOLD_METERS,
	isDispatchedAssetDeviationDue,
	isTargetAssetRouteStale,
} from './poi-assignment-routing'

// The deviation rule's own decision logic, unit-tested directly now
// that it's a pure function separated from the engine's I/O (DB reads, the
// RoutingProvider call). Previously only exercised end-to-end through
// `poi-assignment-routing.integration.test.ts`, which still stands as the
// non-regression net for the wiring around these two functions (crew/route
// lookups, the actual recompute call) — this file covers only the rule
// itself: threshold, cooldown, and the fact that a target-Asset destination
// uses a different threshold than the dispatched Asset's own drift.
describe('isDispatchedAssetDeviationDue (the dispatched Asset’s own drift, 75m + 30s cooldown)', () => {
	it('does not recompute under the 75m threshold', () => {
		expect(isDispatchedAssetDeviationDue(74, undefined, 1_000_000)).toBe(false)
	})

	it('recomputes once the deviation crosses 75m and no recompute is on cooldown', () => {
		expect(isDispatchedAssetDeviationDue(76, undefined, 1_000_000)).toBe(true)
	})

	it('does not recompute a second time for a deviation less than 30s after the last recompute (anti-rebound)', () => {
		const lastRecomputeAt = 1_000_000
		const now = lastRecomputeAt + DISPATCHED_ASSET_DEVIATION_COOLDOWN_MS - 1

		expect(isDispatchedAssetDeviationDue(76, lastRecomputeAt, now)).toBe(false)
	})

	it('recomputes again once the cooldown has fully elapsed', () => {
		const lastRecomputeAt = 1_000_000
		const now = lastRecomputeAt + DISPATCHED_ASSET_DEVIATION_COOLDOWN_MS

		expect(isDispatchedAssetDeviationDue(76, lastRecomputeAt, now)).toBe(true)
	})

	it('never recomputes exactly at the threshold (boundary is inclusive of "no recompute")', () => {
		expect(
			isDispatchedAssetDeviationDue(DISPATCHED_ASSET_DEVIATION_THRESHOLD_METERS, undefined, 0),
		).toBe(false)
	})
})

describe('isTargetAssetRouteStale (a target-Asset destination, 250m, no cooldown)', () => {
	it('is not stale under the 250m threshold — even past the dispatched-Asset 75m threshold that governs the other rule', () => {
		// 100m is well past DISPATCHED_ASSET_DEVIATION_THRESHOLD_METERS (75) but
		// nowhere near TARGET_ASSET_DEVIATION_THRESHOLD_METERS (250) — the same
		// magnitude of drift is judged differently depending on which side of the
		// dispatch it applies to.
		expect(DISPATCHED_ASSET_DEVIATION_THRESHOLD_METERS).toBeLessThan(100)
		expect(isTargetAssetRouteStale('ok', 100)).toBe(false)
	})

	it('is stale once the target has moved past 250m from the last computed route', () => {
		expect(isTargetAssetRouteStale('ok', TARGET_ASSET_DEVIATION_THRESHOLD_METERS + 1)).toBe(true)
	})

	it('is stale when no route has ever been stored yet', () => {
		expect(isTargetAssetRouteStale(undefined, null)).toBe(true)
	})

	it('is stale when the last route did not resolve (not_found/unavailable)', () => {
		expect(isTargetAssetRouteStale('not_found', null)).toBe(true)
		expect(isTargetAssetRouteStale('unavailable', null)).toBe(true)
	})

	it('is never stale while a recompute is already in flight, regardless of deviation', () => {
		expect(isTargetAssetRouteStale('computing', 10_000)).toBe(false)
	})
})
