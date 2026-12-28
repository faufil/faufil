import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BetweenAsset } from './between-assets-model'
import {
	BETWEEN_DEBOUNCE_MS,
	type RunTravelTimes,
	travelTimesCadenceMs,
	useBetweenTravelTimes,
} from './use-between-travel-times'

function asset(id: string, lat: number): BetweenAsset {
	return { id, name: id, lat, lon: 5, stale: false, profile: 'pedestrian' }
}

function answer(ids: string[], seconds: number) {
	return {
		status: 'matrix' as const,
		assets: ids.map((assetId) => ({ assetId, positionAt: '2026-12-28T08:00:00.000Z' })),
		rows: ids.map(() => ({
			status: 'ok' as const,
			slopeIgnored: true,
			avoidIgnored: false,
			trips: ids.map(() => ({ durationSeconds: seconds, distanceMeters: 100 })),
		})),
	}
}

type Props = { open: boolean; enabled: boolean; assets: BetweenAsset[]; run: RunTravelTimes }

function setup(initial: Partial<Props> = {}) {
	const run = vi.fn<RunTravelTimes>(async (ids) => answer(ids, 60))
	const props: Props = {
		open: true,
		enabled: true,
		assets: [asset('a', 45), asset('b', 45.01)],
		run,
		...initial,
	}
	const hook = renderHook((p: Props) => useBetweenTravelTimes(p), { initialProps: props })
	return { run, hook, props }
}

async function advance(ms: number) {
	await act(async () => {
		await vi.advanceTimersByTimeAsync(ms)
	})
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useBetweenTravelTimes', () => {
	it('asks once the tab is open, then shows the answer', async () => {
		const { run, hook } = setup()
		expect(run).not.toHaveBeenCalled()
		await advance(BETWEEN_DEBOUNCE_MS)
		expect(run).toHaveBeenCalledWith(['a', 'b'])
		expect(hook.result.current.matrix?.assetIds).toEqual(['a', 'b'])
	})

	it('asks nothing while disabled (tab closed, page hidden, crow flies)', async () => {
		const { run } = setup({ enabled: false })
		await advance(120_000)
		expect(run).not.toHaveBeenCalled()
	})

	it('asks again at the cadence only once a Moyen moved enough', async () => {
		const { run, hook, props } = setup()
		await advance(BETWEEN_DEBOUNCE_MS)
		await advance(travelTimesCadenceMs(2))
		expect(run).toHaveBeenCalledTimes(1)
		// 0.0003° ≈ 33 m on foot: not enough.
		hook.rerender({ ...props, assets: [asset('a', 45.0003), asset('b', 45.01)] })
		await advance(travelTimesCadenceMs(2))
		expect(run).toHaveBeenCalledTimes(1)
		hook.rerender({ ...props, assets: [asset('a', 45.001), asset('b', 45.01)] })
		await advance(travelTimesCadenceMs(2))
		expect(run).toHaveBeenCalledTimes(2)
	})

	it('asks nothing new when coming back with the same Moyens within the cadence', async () => {
		const { run, hook, props } = setup()
		await advance(BETWEEN_DEBOUNCE_MS)
		hook.rerender({ ...props, enabled: false })
		hook.rerender({ ...props, enabled: true })
		await advance(BETWEEN_DEBOUNCE_MS)
		expect(run).toHaveBeenCalledTimes(1)
		expect(hook.result.current.matrix?.assetIds).toEqual(['a', 'b'])
	})

	it('keeps the last values while the next answer is awaited', async () => {
		const { run, hook, props } = setup()
		await advance(BETWEEN_DEBOUNCE_MS)
		run.mockImplementation(() => new Promise(() => {}))
		hook.rerender({ ...props, assets: [...props.assets, asset('c', 45.02)] })
		await advance(BETWEEN_DEBOUNCE_MS)
		expect(run).toHaveBeenCalledTimes(2)
		expect(hook.result.current.matrix?.assetIds).toEqual(['a', 'b'])
	})

	it('ignores a superseded answer and reads a failure as unavailable', async () => {
		const { run, hook } = setup()
		run.mockResolvedValueOnce({ status: 'superseded' })
		await advance(BETWEEN_DEBOUNCE_MS)
		expect(hook.result.current.matrix).toBeNull()
		const second = setup({ run: vi.fn<RunTravelTimes>().mockRejectedValue(new Error('down')) })
		await advance(BETWEEN_DEBOUNCE_MS)
		expect(second.hook.result.current.matrix?.rows).toEqual([
			{ status: 'unavailable' },
			{ status: 'unavailable' },
		])
	})

	it('drops the answer once the tab closes', async () => {
		const { hook, props } = setup()
		await advance(BETWEEN_DEBOUNCE_MS)
		hook.rerender({ ...props, open: false, enabled: false })
		expect(hook.result.current.matrix).toBeNull()
	})

	it('asks nothing beyond 100 Moyens', async () => {
		const many = Array.from({ length: 101 }, (_, index) => asset(`m${index}`, 45 + index / 100))
		const { run, hook } = setup({ assets: many })
		await advance(BETWEEN_DEBOUNCE_MS)
		expect(run).not.toHaveBeenCalled()
		expect(hook.result.current.tooMany).toBe(true)
	})

	it('waits 60 s between requests beyond 30 Moyens', () => {
		expect(travelTimesCadenceMs(30)).toBe(30_000)
		expect(travelTimesCadenceMs(31)).toBe(60_000)
	})
})
