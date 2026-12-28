import type { MapMeasureRouteResult } from '@faufil/domain'
import { act, renderHook } from '@testing-library/react'
import type { MapLayerMouseEvent } from 'react-map-gl/maplibre'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MeasureLookup } from './measure-model'
import { useMapMeasureState } from './use-map-measure'
import { MEASURE_ROUTE_DEBOUNCE_MS, type RunMeasureRoute } from './use-measure-route'

const click = (lat: number, lon: number) => ({ lngLat: { lat, lng: lon } }) as MapLayerMouseEvent
const okRoute = (meters: number): MapMeasureRouteResult => ({
	status: 'ok',
	legs: [
		{
			geometry: {
				type: 'LineString',
				coordinates: [
					[5.37, 44.75],
					[5.4, 44.73],
				],
			},
			distanceMeters: meters,
			durationSeconds: 600,
		},
	],
})

type Props = {
	available?: boolean
	drawSessionOpen?: boolean
	menuOpen?: boolean
	lookup?: MeasureLookup
}
const noLookup: MeasureLookup = { asset: () => undefined, poi: () => undefined }

function setup(run: RunMeasureRoute, initial: Props = {}) {
	const closeDrawSessions = vi.fn()
	const hook = renderHook(
		(props: Props) =>
			useMapMeasureState({
				available: props.available ?? true,
				drawSessionOpen: props.drawSessionOpen ?? false,
				menuOpen: props.menuOpen ?? false,
				lookup: props.lookup ?? noLookup,
				closeDrawSessions,
				run,
			}),
		{ initialProps: initial },
	)
	return { ...hook, closeDrawSessions }
}

async function settle() {
	await act(async () => {
		await vi.advanceTimersByTimeAsync(MEASURE_ROUTE_DEBOUNCE_MS)
	})
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useMapMeasureState', () => {
	it('opens on the button, closing the drawing tools, and clears the drawing on close', () => {
		const { result, closeDrawSessions } = setup(vi.fn())
		act(() => result.current.toggle())
		expect(result.current.active).toBe(true)
		expect(closeDrawSessions).toHaveBeenCalledOnce()

		act(() => result.current.addMapPoint(click(44.75, 5.37)))
		act(() => result.current.toggle())
		act(() => result.current.toggle())
		expect(result.current.placed).toEqual([])
	})

	it('adds, removes the last point, and clears', () => {
		const { result } = setup(vi.fn())
		act(() => result.current.toggle())
		act(() => result.current.addMapPoint(click(44.75, 5.37)))
		act(() => result.current.pick?.({ kind: 'map', lat: 44.73, lon: 5.4 }))
		expect(result.current.placed).toHaveLength(2)
		act(() => result.current.removeLast())
		expect(result.current.placed).toHaveLength(1)
		act(() => result.current.clear())
		expect(result.current.placed).toHaveLength(0)
	})

	it('only picks Moyens and POI while open', () => {
		const { result } = setup(vi.fn())
		expect(result.current.pick).toBeNull()
		act(() => result.current.toggle())
		expect(result.current.pick).toBeTypeOf('function')
	})

	it('closes when a drawing tool opens or the tool stops being offered', () => {
		const { result, rerender } = setup(vi.fn())
		act(() => result.current.toggle())
		rerender({ drawSessionOpen: true })
		expect(result.current.active).toBe(false)

		rerender({})
		act(() => result.current.toggle())
		rerender({ available: false })
		expect(result.current.active).toBe(false)
	})

	it('closes on Escape, but leaves Escape to an open context menu first', () => {
		const { result, rerender } = setup(vi.fn(), { menuOpen: true })
		act(() => result.current.toggle())
		act(() => {
			window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
		})
		expect(result.current.active).toBe(true)

		rerender({ menuOpen: false })
		act(() => {
			window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
		})
		expect(result.current.active).toBe(false)
	})

	it('measures as the crow flies without calling the server', async () => {
		const run = vi.fn()
		const { result } = setup(run)
		act(() => result.current.toggle())
		act(() => result.current.addMapPoint(click(44.75, 5.37)))
		act(() => result.current.addMapPoint(click(44.73, 5.4)))
		await settle()
		expect(run).not.toHaveBeenCalled()
		expect(result.current.summary.totalMeters).toBeGreaterThan(0)
	})

	it('asks for the route once, 300 ms after the last click, and keeps the points on a mode change', async () => {
		const run = vi.fn<RunMeasureRoute>().mockResolvedValue(okRoute(4200))
		const { result } = setup(run)
		act(() => result.current.toggle())
		act(() => result.current.setMode('foot'))
		act(() => result.current.addMapPoint(click(44.75, 5.37)))
		act(() => result.current.addMapPoint(click(44.73, 5.4)))
		expect(result.current.summary.legs[0].state).toBe('pending')
		await settle()
		expect(run).toHaveBeenCalledOnce()
		expect(run).toHaveBeenCalledWith({
			mode: 'foot',
			points: [
				{ lat: 44.75, lon: 5.37 },
				{ lat: 44.73, lon: 5.4 },
			],
		})
		expect(result.current.summary.totalMeters).toBe(4200)

		act(() => result.current.setMode('car'))
		expect(result.current.placed).toHaveLength(2)
		await settle()
		expect(run).toHaveBeenLastCalledWith(expect.objectContaining({ mode: 'car' }))
	})

	it('drops an answer that comes back after the points changed', async () => {
		let answerFirst: (result: MapMeasureRouteResult) => void = () => {}
		const run = vi
			.fn<RunMeasureRoute>()
			.mockImplementationOnce(
				() =>
					new Promise((resolve) => {
						answerFirst = resolve
					}),
			)
			.mockResolvedValue(okRoute(9000))
		const { result } = setup(run)
		act(() => result.current.toggle())
		act(() => result.current.setMode('car'))
		act(() => result.current.addMapPoint(click(44.75, 5.37)))
		act(() => result.current.addMapPoint(click(44.73, 5.4)))
		await settle()
		act(() => result.current.addMapPoint(click(44.7, 5.42)))
		await settle()
		await act(async () => answerFirst(okRoute(1)))
		expect(result.current.summary.legs).toHaveLength(2)
		expect(result.current.summary.totalMeters).not.toBe(1)
	})

	it('says the route is unavailable when the call fails', async () => {
		const run = vi.fn<RunMeasureRoute>().mockRejectedValue(new Error('ORS down'))
		const { result } = setup(run)
		act(() => result.current.toggle())
		act(() => result.current.setMode('foot'))
		act(() => result.current.addMapPoint(click(44.75, 5.37)))
		act(() => result.current.addMapPoint(click(44.73, 5.4)))
		await settle()
		expect(result.current.summary.unavailable).toBe(true)
	})

	it('follows a snapped Moyen that moves, and asks again once it has gone about 100 m', async () => {
		const run = vi.fn<RunMeasureRoute>().mockResolvedValue(okRoute(4200))
		const at = (lat: number): MeasureLookup => ({
			asset: () => ({ lat, lon: 5.42, name: 'Binôme Laval' }),
			poi: () => undefined,
		})
		const { result, rerender } = setup(run, { lookup: at(44.7001) })
		act(() => result.current.toggle())
		act(() => result.current.setMode('foot'))
		act(() => result.current.addMapPoint(click(44.75, 5.37)))
		act(() => result.current.pick?.({ kind: 'asset', id: 'laval' }))
		await settle()
		expect(run).toHaveBeenCalledOnce()

		rerender({ lookup: at(44.7002) })
		expect(result.current.placed[1].lat).toBe(44.7002)
		expect(result.current.summary.totalMeters).toBe(4200)
		await settle()
		expect(run).toHaveBeenCalledOnce()

		rerender({ lookup: at(44.705) })
		await settle()
		expect(run).toHaveBeenCalledTimes(2)
	})
})
