import { describe, expect, it } from 'vitest'

import { buildRoutingView, tourGeoJSON } from './routing-view'

const NOW = new Date('2026-12-21T10:00:00Z').getTime()
const line = (lon: number) => ({
	type: 'LineString' as const,
	coordinates: [
		[lon, 45],
		[lon + 0.01, 45],
	] as [number, number][],
})
const pois = [
	{ id: 'p1', name: 'Un', lat: 45, lon: 5 },
	{ id: 'p2', name: 'Deux', lat: 45.1, lon: 5.1 },
	{ id: 'p3', name: 'Trois', lat: 45.2, lon: 5.2 },
	{ id: 'free', name: 'Libre', lat: 45.3, lon: 5.3 },
]
const assets = [
	{ id: 'a', name: 'Alpha' },
	{ id: 'b', name: 'Bravo' },
]
const stop = (poiId: string, pinned = false) => ({ id: `s-${poiId}`, poiId, pinned })
const leg = (poiId: string, durationSeconds: number | null) => ({
	poiId,
	geometry: durationSeconds === null ? null : line(5),
	durationSeconds,
})
const headRoute = {
	poiAssignmentId: 'h1',
	status: 'ok',
	geometry: line(4),
	durationSeconds: 600,
	computedAt: new Date(NOW - 120_000),
}

describe('buildRoutingView', () => {
	const view = buildRoutingView({
		tours: [
			{
				assetId: 'a',
				head: { id: 'h1', poiId: 'p1', targetAssetId: null },
				stops: [stop('p2', true), stop('p3')],
				legs: [leg('p2', 300), leg('p3', null)],
			},
		],
		assets,
		pois,
		headRoutes: [headRoute],
		now: NOW,
	})

	it('numbers the head then the planned POI and chains arrival times', () => {
		expect(view.cards[0]?.points.map((p) => [p.rank, p.name, p.enRoute, p.pinned])).toEqual([
			[1, 'Un', true, false],
			[2, 'Deux', false, true],
			[3, 'Trois', false, false],
		])
		// An unknown leg leaves no time to announce.
		expect(view.cards[0]?.points.map((p) => p.eta)).toEqual([NOW + 480_000, NOW + 780_000, null])
	})

	it('sums up the tours and counts the free POI', () => {
		expect(view.pointCount).toBe(3)
		// The third point has no time, so neither does the end.
		expect(view.estimatedEnd).toBeNull()
		expect(view.freePoiCount).toBe(1)
		expect(view.cards[0]?.canAdvance).toBe(false)
	})

	it('offers the next point once the head is reached', () => {
		const reached = buildRoutingView({
			tours: [{ assetId: 'b', head: null, stops: [stop('p2')], legs: null }],
			assets,
			pois,
			headRoutes: [],
			now: NOW,
		})
		expect(reached.cards[0]?.canAdvance).toBe(true)
		expect(reached.cards[0]?.points[0]).toMatchObject({ rank: 1, enRoute: false, eta: null })
		expect(reached.estimatedEnd).toBeNull()
	})

	it('splits the current trip from the following ones', () => {
		const geojson = tourGeoJSON(view.cards, new Map([['a', '#123456']]))
		expect(geojson.features.map((f) => f.properties)).toEqual([
			{ color: '#123456', planned: false },
			{ color: '#123456', planned: true },
		])
	})
})
