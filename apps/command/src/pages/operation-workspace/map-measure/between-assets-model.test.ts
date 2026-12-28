import type { MapMeasureRow } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import {
	type BetweenAsset,
	type TravelMatrix,
	betweenSummary,
	drawnPairs,
	linksFrom,
	movedEnough,
} from './between-assets-model'

// About 111 m per 0.001° of latitude.
function asset(id: string, lat: number, extra: Partial<BetweenAsset> = {}): BetweenAsset {
	return { id, name: id.toUpperCase(), lat, lon: 5, stale: false, ...extra }
}

function okRow(trips: (number | null)[], slopeIgnored = false): MapMeasureRow {
	return {
		status: 'ok',
		slopeIgnored,
		avoidIgnored: false,
		trips: trips.map((seconds) =>
			seconds == null ? null : { durationSeconds: seconds, distanceMeters: seconds * 10 },
		),
	}
}

function matrix(ids: string[], rows: MapMeasureRow[]): TravelMatrix {
	return { assetIds: ids, rows }
}

describe('betweenSummary, as the crow flies', () => {
	it('gives no line for no Moyen and for a single one', () => {
		expect(betweenSummary('crow', [], null).nearest).toEqual([])
		const [only] = betweenSummary('crow', [asset('a', 45)], null).nearest
		expect(only?.to).toBeNull()
		expect(only?.link).toBeNull()
	})

	it('finds the nearest of each, the closest pairs first', () => {
		const assets = [asset('a', 45), asset('b', 45.001), asset('c', 45.01)]
		const { nearest } = betweenSummary('crow', assets, null)
		expect(nearest.map((row) => [row.from.id, row.to?.id])).toEqual([
			['a', 'b'],
			['b', 'a'],
			['c', 'b'],
		])
		expect(nearest[0]?.link?.value).toBeCloseTo(111, 0)
		expect(nearest[0]?.link?.state).toBe('ok')
	})

	it('measures 0 m between two Moyens at the same place', () => {
		const { nearest } = betweenSummary('crow', [asset('a', 45), asset('b', 45)], null)
		expect(nearest.map((row) => row.link?.value)).toEqual([0, 0])
	})

	it('keeps a stale Moyen, flagged', () => {
		const assets = [asset('a', 45, { stale: true }), asset('b', 45.001)]
		const [first] = betweenSummary('crow', assets, null).nearest
		expect(first?.link?.stale).toBe(true)
	})

	it('measures a drone as the crow flies', () => {
		const assets = [asset('a', 45, { profile: 'aerial' }), asset('b', 45.001)]
		expect(betweenSummary('crow', assets, null).nearest[0]?.link?.state).toBe('ok')
	})
})

describe('betweenSummary, travel time', () => {
	const assets = [asset('a', 45), asset('b', 45.001), asset('c', 45.002)]

	it('waits for the server', () => {
		const { nearest } = betweenSummary('travel', assets, null)
		expect(nearest.every((row) => row.link?.state === 'pending')).toBe(true)
	})

	it('reads each Moyen its own row: there and back can differ', () => {
		const answer = matrix(
			['a', 'b', 'c'],
			[okRow([0, 300, 100]), okRow([60, 0, 500]), okRow([400, 90, 0])],
		)
		const { nearest } = betweenSummary('travel', assets, answer)
		const pairs = nearest.map((row) => [row.from.id, row.to?.id, row.link?.value])
		expect(pairs).toEqual([
			['b', 'a', 60],
			['c', 'b', 90],
			['a', 'c', 100],
		])
	})

	it('says « Pas d’itinéraire » for a drone, after the others', () => {
		const answer = matrix(
			['a', 'b', 'c'],
			[{ status: 'no_profile' }, okRow([60, 0, 500]), okRow([400, 90, 0])],
		)
		const { nearest } = betweenSummary('travel', assets, answer)
		expect(nearest.at(-1)?.from.id).toBe('a')
		expect(nearest.at(-1)?.link?.state).toBe('noRoute')
		expect(nearest.at(-1)?.to).toBeNull()
	})

	it('says the route service is down for a row ORS could not compute', () => {
		const answer = matrix(
			['a', 'b', 'c'],
			[{ status: 'unavailable' }, okRow([60, 0, 5]), okRow([4, 9, 0])],
		)
		expect(betweenSummary('travel', assets, answer).nearest.at(-1)?.link?.state).toBe('unavailable')
	})

	it('skips a Moyen with no path and says so when none has one', () => {
		const answer = matrix(
			['a', 'b', 'c'],
			[okRow([0, null, null]), okRow([60, 0, 500]), okRow([400, 90, 0])],
		)
		const last = betweenSummary('travel', assets, answer).nearest.at(-1)
		expect(last?.link?.state).toBe('noPath')
	})

	it('keeps a Moyen the answer does not know yet as pending', () => {
		const answer = matrix(['a', 'b'], [okRow([0, 60]), okRow([60, 0])])
		const row = betweenSummary('travel', assets, answer).nearest.find((r) => r.from.id === 'c')
		expect(row?.link?.state).toBe('pending')
	})

	it('carries the flat-slope flag of a row on foot', () => {
		const answer = matrix(['a', 'b'], [okRow([0, 60], true), okRow([60, 0])])
		const [a] = linksFrom('travel', assets.slice(0, 2), answer, 'a')
		expect(a?.slopeIgnored).toBe(true)
	})
})

describe('linksFrom', () => {
	it('gives one link toward every other Moyen', () => {
		const assets = [asset('a', 45), asset('b', 45.001), asset('c', 45.002)]
		expect(linksFrom('crow', assets, null, 'b').map((link) => link.to.id)).toEqual(['a', 'c'])
		expect(linksFrom('crow', assets, null, 'z')).toEqual([])
	})
})

describe('drawnPairs', () => {
	it('draws every pair once', () => {
		const assets = [asset('a', 45), asset('b', 45.001), asset('c', 45.002)]
		expect(drawnPairs(assets).map(([from, to]) => `${from.id}${to.id}`)).toEqual(['ab', 'ac', 'bc'])
	})

	it('draws no thin line beyond 40 Moyens', () => {
		const many = Array.from({ length: 41 }, (_, index) => asset(`m${index}`, 45 + index / 1000))
		expect(drawnPairs(many)).toEqual([])
	})
})

describe('movedEnough', () => {
	const before = new Map([['a', { lat: 45, lon: 5 }]])

	it('asks again past 50 m on foot and 200 m by vehicle', () => {
		const walker = [asset('a', 45.0006, { profile: 'pedestrian' })]
		const car = [asset('a', 45.0006, { profile: 'vehicle' })]
		expect(movedEnough(walker, before)).toBe(true)
		expect(movedEnough(car, before)).toBe(false)
		expect(movedEnough([asset('a', 45.002, { profile: 'vehicle' })], before)).toBe(true)
	})

	it('asks again for a Moyen it never sent', () => {
		expect(movedEnough([asset('b', 45)], before)).toBe(true)
	})
})
