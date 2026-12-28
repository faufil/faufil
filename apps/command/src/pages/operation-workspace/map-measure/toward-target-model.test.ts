import { describe, expect, it } from 'vitest'

import type { BetweenAsset } from './between-assets-model'
import {
	type TowardEntry,
	type TowardRow,
	holdOrder,
	resolveTarget,
	towardRows,
} from './toward-target-model'

const at = { lat: 45, lon: 5 }

function asset(id: string, lat: number, extra: Partial<BetweenAsset> = {}): BetweenAsset {
	return { id, name: id, lat, lon: 5, stale: false, ...extra }
}

const ok = (assetId: string, durationSeconds: number | null): TowardEntry => ({
	assetId,
	status: 'ok',
	trip: durationSeconds == null ? null : { durationSeconds, distanceMeters: 1000 },
	geometry: null,
	slopeIgnored: false,
	avoidIgnored: false,
})

const ids = (rows: TowardRow[]) => rows.map((row) => row.asset.id)

describe('towardRows, as the crow flies', () => {
	it('puts the nearest first, a tie by name', () => {
		const assets = [asset('far', 45.02), asset('b', 45.01), asset('a', 44.99)]
		const rows = towardRows({ mode: 'crow', assets, at, entries: null })
		expect(ids(rows)).toEqual(['a', 'b', 'far'])
		expect(rows[0]?.value).toBeCloseTo(1112, -1)
	})

	it('leaves out the Moyen aimed at', () => {
		const assets = [asset('a', 45.01), asset('target', 45)]
		const rows = towardRows({ mode: 'crow', assets, at, entries: null, targetAssetId: 'target' })
		expect(ids(rows)).toEqual(['a'])
	})
})

describe('towardRows, in travel time', () => {
	const assets = [
		asset('slow', 45.01),
		asset('fast', 45.02),
		asset('drone', 45.007),
		asset('stuck', 45.01),
		asset('down', 45.01),
		asset('also-fast', 45.02),
	]
	const entries: TowardEntry[] = [
		ok('fast', 600),
		ok('also-fast', 600),
		ok('slow', 1200),
		ok('stuck', null),
		{ assetId: 'drone', status: 'no_profile' },
		{ assetId: 'down', status: 'unavailable' },
	]

	it('puts the fastest first, a tie by name, then no path, then the drone', () => {
		const rows = towardRows({ mode: 'travel', assets, at, entries })
		expect(ids(rows)).toEqual(['also-fast', 'fast', 'slow', 'stuck', 'down', 'drone'])
		expect(rows.map((row) => row.state)).toEqual([
			'ok',
			'ok',
			'ok',
			'noPath',
			'unavailable',
			'noRoute',
		])
	})

	it('gives a drone its distance as the crow flies', () => {
		const drone = towardRows({ mode: 'travel', assets, at, entries }).at(-1)
		expect(drone?.crowMeters).toBeCloseTo(778, -1)
		expect(drone?.value).toBeNull()
	})

	it('lists only the Moyens the server ranked', () => {
		const rows = towardRows({ mode: 'travel', assets, at, entries: [ok('slow', 60)] })
		expect(ids(rows)).toEqual(['slow'])
	})

	it('waits for the server', () => {
		expect(towardRows({ mode: 'travel', assets, at, entries: null })).toEqual([])
	})
})

describe('resolveTarget', () => {
	const lookup = {
		asset: (id: string) => (id === 'a' ? { lat: 45, lon: 5, name: 'A' } : undefined),
		poi: (id: string) => (id === 'p' ? { lat: 46, lon: 6, name: 'P' } : undefined),
	}

	it('finds a POI, a Moyen or the point', () => {
		expect(resolveTarget({ kind: 'poi', id: 'p' }, lookup)).toEqual({ lat: 46, lon: 6 })
		expect(resolveTarget({ kind: 'asset', id: 'a' }, lookup)).toEqual({ lat: 45, lon: 5 })
		expect(resolveTarget({ kind: 'point', at: { lat: 1, lon: 2 } }, lookup)).toEqual({
			lat: 1,
			lon: 2,
		})
	})

	it('has nothing while the point waits for its click', () => {
		expect(resolveTarget({ kind: 'point', at: null }, lookup)).toBeNull()
	})

	it('says a POI deleted or archived is gone', () => {
		expect(resolveTarget({ kind: 'poi', id: 'gone' }, lookup)).toBe('gone')
	})
})

describe('holdOrder', () => {
	const rows = (...names: string[]) => names.map(rowFor)
	const rowFor = (id: string): TowardRow => ({
		asset: asset(id, 45),
		state: 'ok',
		value: 60,
		crowMeters: 0,
		geometry: null,
		slopeIgnored: false,
		avoidIgnored: false,
	})

	it('keeps the order shown, with the new values', () => {
		const held = holdOrder(rows('b', 'a', 'c'), ['a', 'b', 'c'])
		expect(ids(held)).toEqual(['a', 'b', 'c'])
	})

	it('drops a Moyen gone and puts a new one last', () => {
		const held = holdOrder(rows('d', 'b'), ['a', 'b'])
		expect(ids(held)).toEqual(['b', 'd'])
	})
})
