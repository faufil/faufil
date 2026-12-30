import { describe, expect, it } from 'vitest'

import {
	type AccessAreasResult,
	areaNotes,
	areaProgress,
	areaRows,
	askedIds,
	checkAll,
	checkedFirst,
	contoursOf,
	outsideOf,
	pickMinutes,
	shadeGeoJSON,
	toggleChecked,
} from './access-area-model'
import type { BetweenAsset } from './between-assets-model'

const asset = (id: string, profile: BetweenAsset['profile'] = 'pedestrian'): BetweenAsset => ({
	id,
	name: id,
	lat: 44.7,
	lon: 5.4,
	stale: false,
	profile,
})

const square = (x: number, y: number, size: number): [number, number][] => [
	[x, y],
	[x + size, y],
	[x + size, y + size],
	[x, y + size],
	[x, y],
]

describe('pickMinutes', () => {
	it('adds a duration, and a fourth takes out the oldest', () => {
		expect(pickMinutes([15], 5)).toEqual([15, 5])
		expect(pickMinutes([15, 5, 10], 30)).toEqual([5, 10, 30])
	})

	it('removes a duration but keeps the last one', () => {
		expect(pickMinutes([15, 5], 15)).toEqual([5])
		expect(pickMinutes([5], 5)).toEqual([5])
	})
})

describe('the Moyens ticked', () => {
	const assets = [asset('a'), asset('b', 'vehicle'), asset('drone', 'aerial')]

	it('asks only for the ticked Moyens that have an itinerary', () => {
		expect(askedIds(assets, new Set(['b', 'drone']))).toEqual(['b'])
	})

	it('« Tout cocher » leaves out the drone and stops at 30', () => {
		expect([...checkAll(assets)]).toEqual(['a', 'b'])
		const many = Array.from({ length: 40 }, (_, i) => asset(`m${i}`))
		expect(checkAll(many).size).toBe(30)
	})

	it('refuses a 31st Moyen, and disables the rest of the list', () => {
		const many = Array.from({ length: 31 }, (_, i) => asset(`m${i}`))
		const full = checkAll(many)
		expect(toggleChecked(full, 'm30', many).has('m30')).toBe(false)
		const rows = areaRows(many, full, null)
		expect(rows.at(-1)).toMatchObject({ checked: false, disabled: true })
		expect(rows[0]).toMatchObject({ checked: true, disabled: false })
	})

	it('ignores a drone or an unlisted Moyen touched on the map', () => {
		expect(toggleChecked(new Set(), 'drone', assets).size).toBe(0)
		expect(toggleChecked(new Set(), 'elsewhere', assets).size).toBe(0)
		const many = [...Array.from({ length: 30 }, (_, i) => asset(`m${i}`)), assets[2]]
		const ticked = new Set(Array.from({ length: 29 }, (_, i) => `m${i}`))
		const afterDrone = toggleChecked(ticked, assets[2].id, many)
		expect(afterDrone).toEqual(ticked)
		expect(toggleChecked(afterDrone, 'm29', many).has('m29')).toBe(true)
	})

	it('reads « À pied », « Véhicule », and disables a drone', () => {
		const rows = areaRows(assets, new Set(), null)
		expect(rows.map((row) => [row.kind, row.disabled])).toEqual([
			['foot', false],
			['vehicle', false],
			['none', true],
		])
	})
})

describe("the phone's list", () => {
	const assets = [asset('a'), asset('b', 'vehicle'), asset('c'), asset('drone', 'aerial')]

	it('puts the Moyens ticked at opening first, the others in their order', () => {
		const rows = areaRows(assets, new Set(['c']), null)
		const ids = (list: typeof rows) => list.map((row) => row.asset.id)
		expect(ids(checkedFirst(rows, new Set(['c'])))).toEqual(['c', 'a', 'b', 'drone'])
		expect(ids(checkedFirst(rows, new Set()))).toEqual(['a', 'b', 'c', 'drone'])
	})

	it('writes « Pente non comptée » only with a Moyen on foot ticked', () => {
		expect(areaNotes(areaRows(assets, new Set(['b']), null))).toEqual([])
		expect(areaNotes(areaRows(assets, new Set(['a']), null))).toEqual(['slopeIgnored'])
	})

	it('writes « 30 moyens au plus » once the limit is reached, not for a drone', () => {
		const many = Array.from({ length: 31 }, (_, i) => asset(`m${i}`, 'vehicle'))
		expect(areaNotes(areaRows(many, checkAll(many), null))).toEqual(['areaLimit'])
	})
})

const ok = (minutes: 5 | 10 | 15 | 30, ring = square(0, 0, 1)) => ({
	minutes,
	status: 'ok' as const,
	polygon: { type: 'Polygon' as const, coordinates: [ring] },
	positionAt: new Date().toISOString(),
	avoidIgnored: false,
})

describe('zones partly back', () => {
	const assets = [asset('a'), asset('b'), asset('c')]
	const result = {
		assets: [
			{ assetId: 'a', status: 'ok', areas: [ok(15)] },
			{ assetId: 'b', status: 'ok', areas: [{ minutes: 15, status: 'pending' }] },
			{ assetId: 'c', status: 'ok', areas: [{ minutes: 15, status: 'unavailable' }] },
		],
		unions: [{ minutes: 15, complete: false, geometry: ok(15).polygon }],
	} as unknown as AccessAreasResult
	const rows = areaRows(assets, new Set(['a', 'b', 'c']), result)

	it('counts « 2 sur 3 » while one zone is computed', () => {
		expect(rows.map((row) => row.state)).toEqual(['ok', 'pending', 'unavailable'])
		expect(areaProgress(rows)).toEqual({ done: 2, total: 3 })
	})

	it('draws no shade until every zone is back', () => {
		expect(shadeGeoJSON(result.unions)).toBeNull()
		expect(shadeGeoJSON([{ ...result.unions[0], complete: true } as never])).not.toBeNull()
	})
})

describe('outsideOf', () => {
	it('cuts each zone out of the world', () => {
		const geometry = {
			type: 'MultiPolygon' as const,
			coordinates: [[square(0, 0, 1)], [square(3, 0, 1)]],
		}
		const [world] = outsideOf(geometry)
		expect(world).toHaveLength(3)
	})

	it('keeps a hole dark, but not a zone inside the hole', () => {
		const geometry = {
			type: 'MultiPolygon' as const,
			coordinates: [[square(0, 0, 10), square(2, 2, 6)], [square(4, 4, 1)]],
		}
		const parts = outsideOf(geometry)
		expect(parts).toHaveLength(2)
		expect(parts[0]?.slice(1)).toEqual([square(0, 0, 10)])
		expect(parts[1]).toEqual([square(2, 2, 6), square(4, 4, 1)])
	})

	it('cuts a zone from the innermost hole around it only', () => {
		const geometry = {
			type: 'MultiPolygon' as const,
			coordinates: [
				[square(0, 0, 20), square(2, 2, 16)],
				[square(4, 4, 12), square(6, 6, 8)],
				[square(9, 9, 1)],
			],
		}
		const parts = outsideOf(geometry)
		expect(parts[0]?.slice(1)).toEqual([square(0, 0, 20)])
		expect(parts[1]).toEqual([square(2, 2, 16), square(4, 4, 12)])
		expect(parts[2]).toEqual([square(6, 6, 8), square(9, 9, 1)])
	})
})

describe('contoursOf', () => {
	const result = {
		assets: [
			{ assetId: 'a', status: 'ok', areas: [ok(5, square(0, 0, 1)), ok(15, square(0, 0, 3))] },
		],
		unions: [],
	} as unknown as AccessAreasResult

	it('writes each duration at the top of its line', () => {
		const { lines, labels } = contoursOf(result, 'a')
		expect(lines.features).toHaveLength(2)
		expect(labels).toEqual([
			{ minutes: 5, label: [1, 1] },
			{ minutes: 15, label: [3, 3] },
		])
	})

	it('shows only the widest zone of a hovered Moyen among several', () => {
		expect(contoursOf(result, 'a', true).labels.map((l) => l.minutes)).toEqual([15])
	})
})
