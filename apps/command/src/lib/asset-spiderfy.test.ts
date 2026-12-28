import { describe, expect, it } from 'vitest'

import {
	SPIDERFY_CIRCLE_MAX,
	type SpiderfyScreenPoint,
	clusterKey,
	computeSpiderfyOffsets,
	groupCollidingMarkers,
} from './asset-spiderfy'

function pt(id: string, x: number, y: number): SpiderfyScreenPoint {
	return { id, x, y }
}

describe('groupCollidingMarkers', () => {
	it('keeps far-apart markers as their own singleton clusters', () => {
		const clusters = groupCollidingMarkers([pt('a', 0, 0), pt('b', 100, 100)], 24)
		expect(clusters).toHaveLength(2)
		expect(clusters.every((c) => c.ids.length === 1)).toBe(true)
	})

	it('groups two markers within the threshold, anchored at their centroid', () => {
		const clusters = groupCollidingMarkers([pt('a', 10, 10), pt('b', 20, 10)], 24)
		expect(clusters).toHaveLength(1)
		expect(clusters[0].ids).toEqual(['a', 'b'])
		expect(clusters[0].anchor).toEqual({ x: 15, y: 10 })
	})

	it('excludes a pair exactly at the threshold (strictly-less collision)', () => {
		// distance exactly 24 → not a collision.
		const clusters = groupCollidingMarkers([pt('a', 0, 0), pt('b', 24, 0)], 24)
		expect(clusters).toHaveLength(2)
	})

	it('groups transitively: a chain of near-neighbours is one pile', () => {
		// a–b close, b–c close, but a–c is 40px apart (> threshold) — still one cluster.
		const clusters = groupCollidingMarkers([pt('a', 0, 0), pt('b', 20, 0), pt('c', 40, 0)], 24)
		expect(clusters).toHaveLength(1)
		expect(clusters[0].ids).toEqual(['a', 'b', 'c'])
	})

	it('separates two distinct piles', () => {
		const clusters = groupCollidingMarkers(
			[pt('a', 0, 0), pt('b', 5, 5), pt('c', 200, 200), pt('d', 205, 205)],
			24,
		)
		expect(clusters).toHaveLength(2)
		expect(clusters[0].ids).toEqual(['a', 'b'])
		expect(clusters[1].ids).toEqual(['c', 'd'])
	})

	it('is deterministic in cluster and member order (first-seen input order)', () => {
		const clusters = groupCollidingMarkers([pt('z', 300, 0), pt('a', 0, 0), pt('b', 8, 0)], 24)
		expect(clusters.map((c) => c.ids)).toEqual([['z'], ['a', 'b']])
	})

	it('handles the empty input', () => {
		expect(groupCollidingMarkers([], 24)).toEqual([])
	})

	// The collision set is every point marker on the map, Asset and
	// POI alike; the function only ever sees opaque, kind-prefixed ids, so a Moyen and a
	// POI at the same spot group exactly like two Moyens would.
	it('groups a Moyen and a POI at the same spot like any other pair', () => {
		const clusters = groupCollidingMarkers([pt('asset:m1', 10, 10), pt('poi:p1', 12, 11)], 24)
		expect(clusters).toHaveLength(1)
		expect(clusters[0].ids).toEqual(['asset:m1', 'poi:p1'])
	})
})

describe('computeSpiderfyOffsets', () => {
	it('returns nothing for a non-positive count', () => {
		expect(computeSpiderfyOffsets(0, 30)).toEqual([])
		expect(computeSpiderfyOffsets(-3, 30)).toEqual([])
	})

	// A lone member is never offset: exact position, no leader line.
	it('never offsets a singleton', () => {
		const offsets = computeSpiderfyOffsets(1, 30)
		expect(offsets).toEqual([{ dx: 0, dy: 0, angle: -Math.PI / 2 }])
	})

	// The ring radius is derived, not a caller-chosen constant: the
	// smallest radius such that two ring neighbours (separated by `separationPx`) don't
	// touch, R = separationPx / (2·sin(π/n)). Worked values from the ADR itself.
	it.each([
		[2, 15],
		[3, 17.32],
		[4, 21.21],
		[8, 39.19],
	])('derives radius %ipx for n=%i from a 30px separation', (n, expectedRadius) => {
		const offsets = computeSpiderfyOffsets(n, 30)
		expect(offsets).toHaveLength(n)
		for (const o of offsets) {
			expect(Math.hypot(o.dx, o.dy)).toBeCloseTo(expectedRadius, 1)
		}
	})

	it('lays small piles on an even ring, first leg pointing up', () => {
		const offsets = computeSpiderfyOffsets(4, 30)
		expect(offsets).toHaveLength(4)
		const radius = 30 / (2 * Math.sin(Math.PI / 4))
		for (const o of offsets) {
			expect(Math.hypot(o.dx, o.dy)).toBeCloseTo(radius, 6)
		}
		// First leg points straight up (screen y grows downward, so dy ≈ -radius).
		expect(offsets[0].dx).toBeCloseTo(0, 6)
		expect(offsets[0].dy).toBeCloseTo(-radius, 6)
	})

	it('spaces ring legs evenly (no two overlap)', () => {
		const offsets = computeSpiderfyOffsets(6, 30)
		for (let i = 0; i < offsets.length; i++) {
			for (let j = i + 1; j < offsets.length; j++) {
				const d = Math.hypot(offsets[i].dx - offsets[j].dx, offsets[i].dy - offsets[j].dy)
				expect(d).toBeGreaterThan(1)
			}
		}
	})

	// The spiral fallback beyond circleMax is retired; a cluster that size
	// renders as a single counted point instead, and never reaches this function (see
	// map-entity-layers.tsx / use-marker-layout.ts). `SPIDERFY_CIRCLE_MAX` is still the
	// domain boundary this function is called up to, so it stays a ring at that boundary.
	it('still lays out a plain ring at n=SPIDERFY_CIRCLE_MAX, the domain boundary', () => {
		const offsets = computeSpiderfyOffsets(SPIDERFY_CIRCLE_MAX, 30)
		expect(offsets).toHaveLength(SPIDERFY_CIRCLE_MAX)
		const radius = 30 / (2 * Math.sin(Math.PI / SPIDERFY_CIRCLE_MAX))
		for (const o of offsets) {
			expect(Math.hypot(o.dx, o.dy)).toBeCloseTo(radius, 6)
		}
	})
})

describe('clusterKey', () => {
	it('is stable regardless of member order', () => {
		expect(clusterKey(['b', 'a', 'c'])).toBe(clusterKey(['c', 'b', 'a']))
	})

	it('distinguishes different member sets', () => {
		expect(clusterKey(['a', 'b'])).not.toBe(clusterKey(['a', 'b', 'c']))
	})
})
