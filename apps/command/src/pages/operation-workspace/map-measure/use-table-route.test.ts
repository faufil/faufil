import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BetweenAsset } from './between-assets-model'
import { TABLE_ROUTE_DELAY_MS, type TableCellRef, useTableRoute } from './use-table-route'

const assets: BetweenAsset[] = [
	{ id: 'a', name: 'Binôme Laval', lat: 44.7, lon: 5.4, stale: false, profile: 'pedestrian' },
	{ id: 'b', name: '4x4 Laval', lat: 44.705, lon: 5.4, stale: false, profile: 'vehicle' },
	{ id: 'd', name: 'Drone de veille', lat: 44.75, lon: 5.37, stale: false, profile: 'aerial' },
]

const way: [number, number][] = [
	[5.4, 44.7],
	[5.41, 44.702],
	[5.4, 44.705],
]

function setup(mode: 'crow' | 'travel' = 'travel') {
	const run = vi.fn().mockResolvedValue({
		status: 'ok',
		legs: [{ geometry: { type: 'LineString', coordinates: way } }],
	})
	const hook = renderHook(
		({ cell }: { cell: TableCellRef | null }) => useTableRoute(cell, mode, assets, run),
		{ initialProps: { cell: null as TableCellRef | null } },
	)
	return { run, ...hook }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useTableRoute', () => {
	it('asks the trip 200 ms after the pointer stays on a case', async () => {
		const { run, result, rerender } = setup()
		rerender({ cell: { fromId: 'a', toId: 'b' } })
		expect(result.current?.routed).toBe(false)
		await act(async () => vi.advanceTimersByTime(TABLE_ROUTE_DELAY_MS - 1))
		expect(run).not.toHaveBeenCalled()
		await act(async () => vi.advanceTimersByTime(1))
		expect(run).toHaveBeenCalledWith({ mode: 'foot', points: expect.any(Array) })
		expect(result.current?.coordinates).toEqual(way)
	})

	it('asks nothing for a case only passed over', async () => {
		const { run, rerender } = setup()
		rerender({ cell: { fromId: 'a', toId: 'b' } })
		await act(async () => vi.advanceTimersByTime(100))
		rerender({ cell: { fromId: 'b', toId: 'a' } })
		await act(async () => vi.advanceTimersByTime(TABLE_ROUTE_DELAY_MS))
		expect(run).toHaveBeenCalledTimes(1)
		expect(run).toHaveBeenCalledWith({ mode: 'car', points: expect.any(Array) })
	})

	it('keeps a trip: coming back to the case asks nothing', async () => {
		const { run, rerender, result } = setup()
		rerender({ cell: { fromId: 'a', toId: 'b' } })
		await act(async () => vi.advanceTimersByTime(TABLE_ROUTE_DELAY_MS))
		rerender({ cell: null })
		rerender({ cell: { fromId: 'a', toId: 'b' } })
		await act(async () => vi.advanceTimersByTime(TABLE_ROUTE_DELAY_MS))
		expect(run).toHaveBeenCalledTimes(1)
		expect(result.current?.routed).toBe(true)
	})

	it('draws a drone’s case as a straight line, without asking', async () => {
		const { run, rerender, result } = setup()
		rerender({ cell: { fromId: 'd', toId: 'a' } })
		await act(async () => vi.advanceTimersByTime(TABLE_ROUTE_DELAY_MS))
		expect(run).not.toHaveBeenCalled()
		expect(result.current?.coordinates).toHaveLength(2)
	})

	it('asks nothing as the crow flies', async () => {
		const { run, rerender, result } = setup('crow')
		rerender({ cell: { fromId: 'a', toId: 'b' } })
		await act(async () => vi.advanceTimersByTime(TABLE_ROUTE_DELAY_MS))
		expect(run).not.toHaveBeenCalled()
		expect(result.current?.routed).toBe(false)
	})
})
