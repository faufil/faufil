import { describe, expect, it } from 'vitest'

import { type TravelMatrix, orderTours } from './tour-order-engine'

// Locations on a line: the trip between two of them lasts the distance between positions,
// unless the pair is listed in `blocked` (an ORS `null` cell).
function lineMatrix(
	positions: Record<string, number>,
	blocked: [string, string][] = [],
): TravelMatrix {
	const keys = Object.keys(positions)
	const index = new Map(keys.map((key, i) => [key, i]))
	const cell = (from: string, to: string) =>
		blocked.some(([a, b]) => (a === from && b === to) || (a === to && b === from))
			? null
			: Math.abs((positions[from] as number) - (positions[to] as number))
	const grid = keys.map((from) => keys.map((to) => cell(from, to)))
	return {
		index,
		durations: grid,
		distances: grid.map((row) => row.map((v) => (v === null ? null : v * 10))),
	}
}

describe('orderTours', () => {
	it('orders one Moyen along the line and gives cumulative arrival times', () => {
		const matrices = { car: lineMatrix({ me: 0, a: 30, b: 10, c: 20 }) }
		const result = orderTours({
			vehicles: [{ id: 'v', profile: 'car', startKey: 'me', frozenKeys: [], pinnedKeys: [] }],
			freeKeys: ['a', 'b', 'c'],
			matrices,
		})
		expect(result.unassigned).toEqual([])
		const [tour] = result.tours
		expect(tour?.stopKeys).toEqual(['b', 'c', 'a'])
		expect(tour?.etaSeconds).toEqual([10, 20, 30])
		expect(tour?.totalDurationSeconds).toBe(30)
		expect(tour?.totalDistanceMeters).toBe(300)
	})

	it('splits POIs between two Moyens by proximity', () => {
		const matrices = {
			car: lineMatrix({ west: -100, east: 100, w1: -90, w2: -80, e1: 90, e2: 80 }),
		}
		const result = orderTours({
			vehicles: [
				{ id: 'W', profile: 'car', startKey: 'west', frozenKeys: [], pinnedKeys: [] },
				{ id: 'E', profile: 'car', startKey: 'east', frozenKeys: [], pinnedKeys: [] },
			],
			freeKeys: ['w1', 'w2', 'e1', 'e2'],
			matrices,
		})
		const byVehicle = Object.fromEntries(result.tours.map((t) => [t.vehicleId, t.stopKeys]))
		expect(byVehicle).toEqual({ W: ['w1', 'w2'], E: ['e1', 'e2'] })
	})

	it('keeps the frozen head first and counts its leg in the total, not in the stops', () => {
		const matrices = { car: lineMatrix({ me: 0, head: 50, near: 5, far: 60 }) }
		const [tour] = orderTours({
			vehicles: [{ id: 'v', profile: 'car', startKey: 'me', frozenKeys: ['head'], pinnedKeys: [] }],
			freeKeys: ['near', 'far'],
			matrices,
		}).tours
		// From the head (50): far (10) then near (55) costs 65; near (45) then far (55) costs 100.
		expect(tour?.stopKeys).toEqual(['far', 'near'])
		expect(tour?.etaSeconds).toEqual([50 + 10, 50 + 10 + 55])
		expect(tour?.totalDurationSeconds).toBe(50 + 10 + 55)
	})

	it('keeps pinned POIs with their Moyen even when another Moyen is closer', () => {
		const matrices = { car: lineMatrix({ A: 0, B: 100, p: 95, x: 3 }) }
		const result = orderTours({
			vehicles: [
				{ id: 'A', profile: 'car', startKey: 'A', frozenKeys: [], pinnedKeys: ['p'] },
				{ id: 'B', profile: 'car', startKey: 'B', frozenKeys: [], pinnedKeys: [] },
			],
			freeKeys: ['x'],
			matrices,
		})
		const byVehicle = Object.fromEntries(result.tours.map((t) => [t.vehicleId, t.stopKeys]))
		expect(byVehicle.A).toContain('p')
		expect(byVehicle.B).not.toContain('p')
		expect(byVehicle.A).toEqual(['x', 'p'])
	})

	it('lets a pinned POI change rank within its Tournée', () => {
		const matrices = { car: lineMatrix({ me: 0, near: 10, far: 20 }) }
		const [tour] = orderTours({
			vehicles: [
				{ id: 'v', profile: 'car', startKey: 'me', frozenKeys: [], pinnedKeys: ['far', 'near'] },
			],
			freeKeys: [],
			matrices,
		}).tours
		expect(tour?.stopKeys).toEqual(['near', 'far'])
	})

	it('reports a POI no Moyen can reach as unassigned, and keeps the others', () => {
		const matrices = {
			car: lineMatrix({ me: 0, ok: 10, island: 500 }, [
				['me', 'island'],
				['ok', 'island'],
			]),
		}
		const result = orderTours({
			vehicles: [{ id: 'v', profile: 'car', startKey: 'me', frozenKeys: [], pinnedKeys: [] }],
			freeKeys: ['ok', 'island'],
			matrices,
		})
		expect(result.unassigned).toEqual([{ key: 'island', reason: 'unreachable' }])
		expect(result.tours[0]?.stopKeys).toEqual(['ok'])
	})

	it('gives a POI unreachable on foot to the Moyen that can drive there', () => {
		const matrices = {
			foot: lineMatrix({ walker: 0, p: 10 }, [['walker', 'p']]),
			car: lineMatrix({ driver: 80, p: 10 }),
		}
		const result = orderTours({
			vehicles: [
				{ id: 'walker', profile: 'foot', startKey: 'walker', frozenKeys: [], pinnedKeys: [] },
				{ id: 'driver', profile: 'car', startKey: 'driver', frozenKeys: [], pinnedKeys: [] },
			],
			freeKeys: ['p'],
			matrices,
		})
		expect(result.unassigned).toEqual([])
		expect(result.tours.find((t) => t.vehicleId === 'driver')?.stopKeys).toEqual(['p'])
	})

	it('never inserts a POI through an unreachable edge, even next to an unreachable pinned one', () => {
		// `pin` is unreachable from `me` and `x` is unreachable from `pin`, `me` and `ok`:
		// no position of the Tournée can take `x` through known edges.
		const matrices = {
			car: lineMatrix({ me: 0, pin: 10, x: 20, ok: 5 }, [
				['me', 'pin'],
				['pin', 'x'],
				['me', 'x'],
				['ok', 'x'],
			]),
		}
		const result = orderTours({
			vehicles: [{ id: 'v', profile: 'car', startKey: 'me', frozenKeys: [], pinnedKeys: ['pin'] }],
			freeKeys: ['x'],
			matrices,
		})
		expect(result.unassigned).toEqual([{ key: 'x', reason: 'unreachable' }])
		expect(result.tours[0]?.stopKeys).toEqual(['pin'])
	})

	it('leaves a POI unassigned with no_vehicle when there is no Moyen at all', () => {
		const result = orderTours({ vehicles: [], freeKeys: ['p'], matrices: {} })
		expect(result.unassigned).toEqual([{ key: 'p', reason: 'no_vehicle' }])
	})

	it('never loses nor duplicates a POI', () => {
		const positions: Record<string, number> = { v1: 0, v2: 40 }
		const free: string[] = []
		for (let i = 0; i < 30; i++) {
			positions[`p${i}`] = (i * 37) % 100
			free.push(`p${i}`)
		}
		const result = orderTours({
			vehicles: [
				{ id: 'v1', profile: 'car', startKey: 'v1', frozenKeys: [], pinnedKeys: [] },
				{ id: 'v2', profile: 'car', startKey: 'v2', frozenKeys: [], pinnedKeys: [] },
			],
			freeKeys: free,
			matrices: { car: lineMatrix(positions) },
		})
		const placed = result.tours.flatMap((t) => t.stopKeys)
		expect([...placed, ...result.unassigned.map((u) => u.key)].sort()).toEqual([...free].sort())
	})

	it('computes 50 POI and 10 Moyens quickly', () => {
		const positions: Record<string, number> = {}
		const vehicles = []
		for (let v = 0; v < 10; v++) {
			positions[`v${v}`] = v * 10
			vehicles.push({
				id: `v${v}`,
				profile: 'car',
				startKey: `v${v}`,
				frozenKeys: [],
				pinnedKeys: [],
			})
		}
		const free: string[] = []
		for (let i = 0; i < 50; i++) {
			positions[`p${i}`] = (i * 53) % 100
			free.push(`p${i}`)
		}
		const start = performance.now()
		const result = orderTours({
			vehicles,
			freeKeys: free,
			matrices: { car: lineMatrix(positions) },
		})
		const elapsed = performance.now() - start
		expect(result.tours.flatMap((t) => t.stopKeys)).toHaveLength(50)
		console.info(`orderTours 50 POI x 10 Moyens: ${elapsed.toFixed(0)} ms`)
		expect(elapsed).toBeLessThan(5000)
	})
})
