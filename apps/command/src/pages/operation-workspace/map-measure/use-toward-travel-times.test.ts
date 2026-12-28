import type { MapMeasureTarget } from '@faufil/domain'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BetweenAsset } from './between-assets-model'
import { BETWEEN_DEBOUNCE_MS, travelTimesCadenceMs } from './use-between-travel-times'
import { type RunTowardTimes, useTowardTravelTimes } from './use-toward-travel-times'

function asset(id: string, lat: number): BetweenAsset {
	return { id, name: id, lat, lon: 5, stale: false, profile: 'pedestrian' }
}

const assets = Array.from({ length: 25 }, (_, n) => asset(`m${n}`, 45 + n / 1000))

// The server's ranking: 20 per page, in the order of `assets`.
const run = vi.fn<RunTowardTimes>(async ({ assetIds, cursor }) => {
	const page = assetIds.slice(cursor, cursor + 20)
	return {
		status: 'target' as const,
		assets: page.map((assetId) => ({
			assetId,
			positionAt: '2026-12-28T08:00:00.000Z',
			status: 'ok' as const,
			trip: { durationSeconds: 60, distanceMeters: 100 },
			geometry: null,
			slopeIgnored: false,
			avoidIgnored: false,
		})),
		nextCursor: cursor + 20 < assetIds.length ? cursor + 20 : null,
	}
})

type Props = {
	enabled: boolean
	assets: BetweenAsset[]
	target: MapMeasureTarget | null
	targetAt: { lat: number; lon: number } | null
	run: RunTowardTimes
}

const poi: MapMeasureTarget = { kind: 'poi', poiId: '00000000-0000-4000-8000-000000000001' }

function setup(initial: Partial<Props> = {}) {
	const props: Props = {
		...{ enabled: true, assets, target: poi, targetAt: { lat: 45, lon: 5 } },
		...{ run, ...initial },
	}
	const hook = renderHook((p: Props) => useTowardTravelTimes(p), { initialProps: props })
	return { hook, props }
}

async function advance(ms: number) {
	await act(async () => {
		await vi.advanceTimersByTimeAsync(ms)
	})
}

beforeEach(() => {
	vi.useFakeTimers()
	run.mockClear()
})
afterEach(() => vi.useRealTimers())

describe('useTowardTravelTimes', () => {
	it('asks for the first 20, then the next ones on demand', async () => {
		const { hook } = setup()
		await advance(BETWEEN_DEBOUNCE_MS)
		expect(run).toHaveBeenCalledTimes(1)
		expect(hook.result.current.entries).toHaveLength(20)
		expect(hook.result.current.more).toBe(true)
		act(() => hook.result.current.showMore())
		await advance(0)
		expect(run).toHaveBeenLastCalledWith(expect.objectContaining({ cursor: 20, target: poi }))
		expect(hook.result.current.entries).toHaveLength(25)
		expect(hook.result.current.more).toBe(false)
	})

	it('follows a target that moves, at the cadence, every page shown', async () => {
		const { hook, props } = setup({ target: { kind: 'asset', assetId: 'x' } })
		await advance(BETWEEN_DEBOUNCE_MS)
		act(() => hook.result.current.showMore())
		await advance(0)
		run.mockClear()
		await advance(travelTimesCadenceMs(assets.length))
		expect(run).not.toHaveBeenCalled() // nothing moved
		hook.rerender({
			...props,
			target: { kind: 'asset', assetId: 'x' },
			targetAt: { lat: 45.01, lon: 5 },
		})
		await advance(travelTimesCadenceMs(assets.length))
		expect(run.mock.calls.map(([input]) => input.cursor)).toEqual([0, 20])
		expect(hook.result.current.entries).toHaveLength(25)
	})

	it('says « Itinéraire indisponible » when the call fails', async () => {
		const failing = vi.fn<RunTowardTimes>(async () => {
			throw new Error('NOT_FOUND')
		})
		const { hook } = setup({ run: failing })
		await advance(BETWEEN_DEBOUNCE_MS)
		expect(hook.result.current.entries?.map((entry) => entry.status)).toContain('unavailable')
	})

	it('asks again at the cadence when a newer request took over', async () => {
		run.mockResolvedValueOnce({ status: 'superseded' })
		const { hook } = setup()
		await advance(BETWEEN_DEBOUNCE_MS)
		expect(hook.result.current.entries).toBeNull()
		await advance(travelTimesCadenceMs(assets.length))
		expect(hook.result.current.entries).toHaveLength(20)
	})

	it('keeps the page asked for when the cadence asks again meanwhile', async () => {
		const { hook, props } = setup({ target: { kind: 'asset', assetId: 'x' } })
		await advance(BETWEEN_DEBOUNCE_MS)
		act(() => hook.result.current.showMore())
		hook.rerender({
			...props,
			target: { kind: 'asset', assetId: 'x' },
			targetAt: { lat: 45.01, lon: 5 },
		})
		await advance(travelTimesCadenceMs(assets.length))
		expect(hook.result.current.entries).toHaveLength(25)
	})

	it('asks nothing while disabled or without a target', async () => {
		setup({ enabled: false })
		setup({ target: null, targetAt: null })
		await advance(120_000)
		expect(run).not.toHaveBeenCalled()
	})
})
