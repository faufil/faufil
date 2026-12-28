import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useMessageBubbleQueue } from './use-message-bubble-queue'

const ASSET_THREAD = {
	targetType: 'asset' as const,
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: 'a1',
}

function message(
	id: string,
	overrides: Partial<{ lat: number | null; isDescending: boolean }> = {},
) {
	return { ...ASSET_THREAD, id, lat: 48.85 as number | null, isDescending: false, ...overrides }
}

type Row = ReturnType<typeof message>

function renderArrivals(visibleThread: typeof ASSET_THREAD | null = null) {
	return renderHook(
		({ allMessages, replayActive }: { allMessages: Row[]; replayActive: boolean }) =>
			useMessageBubbleQueue({ allMessages, replayActive, visibleThread }),
		{ initialProps: { allMessages: [message('m1')], replayActive: false } },
	)
}

function arrive(
	rerender: (props: { allMessages: Row[]; replayActive: boolean }) => void,
	allMessages: Row[],
	replayActive = false,
) {
	act(() => rerender({ allMessages, replayActive }))
}

beforeEach(() => {
	vi.useFakeTimers()
})
afterEach(() => {
	vi.useRealTimers()
})

describe('useMessageBubbleQueue', () => {
	it('does not open a bubble for messages already present on first resolution', () => {
		const { result } = renderArrivals()
		expect(result.current.bubbleQueue.openId).toBeNull()
	})

	it('treats the first loaded list as old, even after an empty loading state', () => {
		const { result, rerender } = renderHook(
			({ allMessages }: { allMessages: Row[] | undefined }) =>
				useMessageBubbleQueue({ allMessages, replayActive: false }),
			{ initialProps: { allMessages: undefined as Row[] | undefined } },
		)
		act(() => rerender({ allMessages: [message('m1'), message('m2')] }))
		expect(result.current.bubbleQueue.openId).toBeNull()
	})

	it('opens a bubble for a message that arrives after the initial resolution', () => {
		const { result, rerender } = renderArrivals()
		arrive(rerender, [message('m1'), message('m2')])
		expect(result.current.bubbleQueue.openId).toBe('m2')
		expect(result.current.openMessage?.id).toBe('m2')
	})

	it('closes the open bubble after 10 s', () => {
		const { result, rerender } = renderArrivals()
		arrive(rerender, [message('m1'), message('m2')])
		act(() => vi.advanceTimersByTime(9_999))
		expect(result.current.bubbleQueue.openId).toBe('m2')
		act(() => vi.advanceTimersByTime(1))
		expect(result.current.bubbleQueue.openId).toBeNull()
	})

	it('still closes when the timer fires before the wall clock has run out', () => {
		const { result, rerender } = renderArrivals()
		arrive(rerender, [message('m1'), message('m2')])
		// The wall clock steps back 1 ms (NTP, coarse Date.now): the timer fires 1 ms early.
		vi.setSystemTime(Date.now() - 1)
		act(() => vi.advanceTimersByTime(10_000))
		expect(result.current.bubbleQueue.openId).toBe('m2')
		act(() => vi.advanceTimersByTime(1))
		expect(result.current.bubbleQueue.openId).toBeNull()
	})

	it('stops the time while held and resumes where it was', () => {
		const { result, rerender } = renderArrivals()
		arrive(rerender, [message('m1'), message('m2')])
		act(() => vi.advanceTimersByTime(6_000))
		act(() => result.current.holdBubble())
		act(() => vi.advanceTimersByTime(60_000))
		expect(result.current.bubbleQueue.openId).toBe('m2')
		act(() => result.current.releaseBubble())
		act(() => vi.advanceTimersByTime(3_999))
		expect(result.current.bubbleQueue.openId).toBe('m2')
		act(() => vi.advanceTimersByTime(1))
		expect(result.current.bubbleQueue.openId).toBeNull()
	})

	it('shows the last of a burst with the count of the others', () => {
		const { result, rerender } = renderArrivals()
		arrive(rerender, [message('m1'), message('m2'), message('m3'), message('m4')])
		expect(result.current.bubbleQueue.openId).toBe('m4')
		expect(result.current.bubbleQueue.othersCount).toBe(2)
		expect(result.current.openMessage?.id).toBe('m4')
	})

	it('keeps the text being read while held, and only raises the count', () => {
		const { result, rerender } = renderArrivals()
		arrive(rerender, [message('m1'), message('m2')])
		act(() => result.current.holdBubble())
		arrive(rerender, [message('m1'), message('m2'), message('m3'), message('m4')])
		expect(result.current.bubbleQueue.openId).toBe('m2')
		expect(result.current.bubbleQueue.othersCount).toBe(2)
	})

	it('opens a bubble for a message without position', () => {
		const { result, rerender } = renderArrivals()
		arrive(rerender, [message('m1'), message('m2', { lat: null })])
		expect(result.current.openMessage?.lat).toBeNull()
	})

	it('never opens a bubble for a message written from the PC', () => {
		const { result, rerender } = renderArrivals()
		arrive(rerender, [message('m1'), message('m2', { isDescending: true })])
		expect(result.current.bubbleQueue.openId).toBeNull()
	})

	it('opens no bubble when the fil is already open in a visible window', () => {
		const { result, rerender } = renderArrivals(ASSET_THREAD)
		arrive(rerender, [message('m1'), message('m2')])
		expect(result.current.bubbleQueue.openId).toBeNull()
	})

	it('opens the bubble when the open fil is another one', () => {
		const { result, rerender } = renderArrivals({ ...ASSET_THREAD, targetAssetId: 'a2' })
		arrive(rerender, [message('m1'), message('m2')])
		expect(result.current.bubbleQueue.openId).toBe('m2')
	})

	it('opens the bubble when the fil is open but the window is hidden', () => {
		const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
		const { result, rerender } = renderArrivals(ASSET_THREAD)
		arrive(rerender, [message('m1'), message('m2')])
		expect(result.current.bubbleQueue.openId).toBe('m2')
		visibility.mockRestore()
	})

	it('opens no bubble during replay, nor for its arrivals once replay ends', () => {
		const { result, rerender } = renderArrivals()
		arrive(rerender, [message('m1'), message('m2')], true)
		expect(result.current.bubbleQueue.openId).toBeNull()
		arrive(rerender, [message('m1'), message('m2')])
		expect(result.current.bubbleQueue.openId).toBeNull()
	})

	it('closeBubble closes the open bubble', () => {
		const { result, rerender } = renderArrivals()
		arrive(rerender, [message('m1'), message('m2')])
		expect(result.current.bubbleQueue.openId).toBe('m2')
		act(() => result.current.closeBubble('m2'))
		expect(result.current.bubbleQueue.openId).toBeNull()
	})

	// Échap closes the open bubble from anywhere on the page.
	it('Escape closes the open bubble', () => {
		const { result, rerender } = renderArrivals()
		arrive(rerender, [message('m1'), message('m2')])
		act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
		expect(result.current.bubbleQueue.openId).toBeNull()
	})
})
