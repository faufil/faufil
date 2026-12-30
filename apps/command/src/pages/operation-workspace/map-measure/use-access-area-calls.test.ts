import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AccessAreasResult } from './access-area-model'
import type { BetweenAsset } from './between-assets-model'
import {
	AREA_FOLLOW_MS,
	AREA_PENDING_MS,
	AREA_RETRY_MS,
	type RunAccessAreas,
	useAccessAreaCalls,
} from './use-access-area-calls'
import { BETWEEN_DEBOUNCE_MS } from './use-between-travel-times'

const asset = (id: string, lat: number): BetweenAsset => ({
	id,
	name: id,
	lat,
	lon: 5,
	stale: false,
	profile: 'pedestrian',
})

const answer = (complete: boolean) =>
	({ assets: [], unions: [{ minutes: 15, complete, geometry: null }] }) as AccessAreasResult

type Props = Parameters<typeof useAccessAreaCalls>[0]

function setup(initial: Partial<Props> = {}, answers: AccessAreasResult[] = [answer(true)]) {
	let call = 0
	const run = vi.fn<RunAccessAreas>(
		async () => answers[Math.min(call++, answers.length - 1)] ?? answer(true),
	)
	const props: Props = {
		enabled: true,
		assets: [asset('a', 45)],
		assetIds: ['a'],
		minutes: [15],
		follow: true,
		run,
		...initial,
	}
	const hook = renderHook((p: Props) => useAccessAreaCalls(p), { initialProps: props })
	return { run, hook, props }
}

async function advance(ms: number) {
	await act(async () => {
		await vi.advanceTimersByTimeAsync(ms)
	})
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useAccessAreaCalls', () => {
	it('asks for the ticked Moyens and durations, then shows the answer', async () => {
		const { run, hook } = setup()
		await advance(BETWEEN_DEBOUNCE_MS)
		expect(run).toHaveBeenCalledWith({ assetIds: ['a'], minutes: [15] })
		expect(hook.result.current).toMatchObject({ fresh: true })
		expect(hook.result.current.result?.unions[0]?.complete).toBe(true)
	})

	it('asks nothing while the tab is closed or nothing is ticked', async () => {
		const closed = setup({ enabled: false })
		const none = setup({ assetIds: [] })
		await advance(AREA_FOLLOW_MS * 2)
		expect(closed.run).not.toHaveBeenCalled()
		expect(none.run).not.toHaveBeenCalled()
	})

	it('asks again while a zone is pending, then stops', async () => {
		const { run } = setup({ follow: false }, [answer(false), answer(true)])
		await advance(BETWEEN_DEBOUNCE_MS)
		await advance(AREA_PENDING_MS)
		expect(run).toHaveBeenCalledTimes(2)
		await advance(AREA_FOLLOW_MS * 3)
		expect(run).toHaveBeenCalledTimes(2)
	})

	it('« Suivre les moyens »: asks again once a minute when a Moyen moved', async () => {
		const { run, hook, props } = setup()
		await advance(BETWEEN_DEBOUNCE_MS)
		await advance(AREA_FOLLOW_MS)
		expect(run).toHaveBeenCalledTimes(1) // nothing moved
		hook.rerender({ ...props, assets: [asset('a', 45.01)] })
		await advance(AREA_FOLLOW_MS)
		expect(run).toHaveBeenCalledTimes(2)
	})

	it('unticked, the zones stay where they are when a Moyen moves', async () => {
		const { run, hook, props } = setup()
		await advance(BETWEEN_DEBOUNCE_MS)
		hook.rerender({ ...props, follow: false, assets: [asset('a', 45.01)] })
		await advance(AREA_FOLLOW_MS * 3)
		expect(run).toHaveBeenCalledTimes(1)
	})

	it('tries again later after a failure', async () => {
		const { run } = setup()
		run.mockRejectedValueOnce(new Error('too many'))
		await advance(BETWEEN_DEBOUNCE_MS)
		await advance(AREA_RETRY_MS)
		expect(run).toHaveBeenCalledTimes(2)
	})

	it('keeps the previous answer, marked not fresh, while the next is awaited', async () => {
		const { hook, props } = setup()
		await advance(BETWEEN_DEBOUNCE_MS)
		hook.rerender({ ...props, minutes: [15, 5] })
		expect(hook.result.current.fresh).toBe(false)
		expect(hook.result.current.result).not.toBeNull()
	})
})
