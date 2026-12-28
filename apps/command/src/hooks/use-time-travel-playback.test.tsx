import { act, renderHook } from '@testing-library/react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/hooks/use-replay-track', () => ({
	useReplayTrack: () => ({ data: null, isLoading: false }),
}))

const { useTimeTravelPlayback } = await import('./use-time-travel-playback')

const TEN = Date.UTC(2026, 11, 26, 10, 0, 0)
const HOUR = 60 * 60 * 1000

// Mirrors `useReplayStartAt`: `scrubCommit(at)` runs in the effect of the render that
// activates the Rejeu tab, with that render's `scrubCommit`.
function useOpenedAt({ isActive, at }: { isActive: boolean; at: number }) {
	const playback = useTimeTravelPlayback({ isActive, operationId: 'op', operationStart: TEN })
	// biome-ignore lint/correctness/useExhaustiveDependencies: same as useReplayStartAt.
	useEffect(() => {
		if (isActive) playback.scrubCommit(at)
	}, [isActive])
	return playback
}

// The press on « Lecture » lands after the render of a live tick and before its
// passive effects, as on a busy machine: a layout effect runs in that window.
function usePlayRightAfterTick() {
	const playback = useTimeTravelPlayback({ isActive: true, operationId: 'op', operationStart: TEN })
	const firstNowMs = useRef(playback.nowMs)
	// biome-ignore lint/correctness/useExhaustiveDependencies: fires once, on the tick.
	useLayoutEffect(() => {
		if (playback.nowMs !== firstNowMs.current) playback.togglePlay()
	}, [playback.nowMs])
	return playback
}

describe('useTimeTravelPlayback', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(TEN)
	})
	afterEach(() => {
		vi.useRealTimers()
	})

	// The page mounts on Pilotage (tab inactive, clock stopped) and the operator
	// opens the Rejeu from a Moyen's sheet an hour later, at a Trajet that started after mount.
	it('stays at `at` when opened later than the page mounted', () => {
		const at = TEN + HOUR / 2
		const { result, rerender } = renderHook(useOpenedAt, {
			initialProps: { isActive: false, at },
		})
		vi.setSystemTime(TEN + HOUR)
		act(() => rerender({ isActive: true, at }))

		expect(result.current.isLive).toBe(false)
		expect(result.current.selectedTime).toBe(at)
		expect(result.current.nowMs).toBe(TEN + HOUR)
	})

	it('goes live when committed at the live edge', () => {
		const { result } = renderHook(() =>
			useTimeTravelPlayback({ isActive: true, operationId: 'op', operationStart: TEN }),
		)
		vi.setSystemTime(TEN + 500)
		act(() => result.current.scrubCommit(TEN - HOUR))
		expect(result.current.isLive).toBe(false)
		act(() => result.current.scrubCommit(TEN + 500))
		expect(result.current.isLive).toBe(true)
	})

	it('plays from the start of the Operation even when pressed right after a live tick', () => {
		const { result } = renderHook(usePlayRightAfterTick)
		act(() => vi.advanceTimersByTime(1000))

		expect(result.current.isLive).toBe(false)
		expect(result.current.isPlaying).toBe(true)
		expect(result.current.selectedTime).toBe(TEN)
	})
})
