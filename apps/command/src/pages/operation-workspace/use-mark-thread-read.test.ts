import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useMarkThreadRead } from './use-mark-thread-read'

function setVisibility(state: 'visible' | 'hidden') {
	Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
	document.dispatchEvent(new Event('visibilitychange'))
}

afterEach(() => setVisibility('visible'))

describe('useMarkThreadRead', () => {
	it('marks the open fil read when it has unread messages and the window is visible', () => {
		const markThreadRead = vi.fn()
		renderHook(() =>
			useMarkThreadRead({ threadKey: 'asset:a', unreadCount: 2, enabled: true, markThreadRead }),
		)
		expect(markThreadRead).toHaveBeenCalledTimes(1)
	})

	it('does nothing when the fil has nothing unread', () => {
		const markThreadRead = vi.fn()
		renderHook(() =>
			useMarkThreadRead({ threadKey: 'asset:a', unreadCount: 0, enabled: true, markThreadRead }),
		)
		expect(markThreadRead).not.toHaveBeenCalled()
	})

	it('leaves a message received while the window is hidden unread, then marks it on return', () => {
		setVisibility('hidden')
		const markThreadRead = vi.fn()
		const { rerender } = renderHook(
			({ unreadCount }) =>
				useMarkThreadRead({ threadKey: 'asset:a', unreadCount, enabled: true, markThreadRead }),
			{ initialProps: { unreadCount: 0 } },
		)
		rerender({ unreadCount: 1 })
		expect(markThreadRead).not.toHaveBeenCalled()

		act(() => setVisibility('visible'))
		expect(markThreadRead).toHaveBeenCalledTimes(1)
	})

	it('sends one call at a time, and checks again once it succeeds', () => {
		const calls: Array<(succeeded: boolean) => void> = []
		const markThreadRead = vi.fn((onSettled: (succeeded: boolean) => void) => calls.push(onSettled))
		const { rerender } = renderHook(
			({ unreadCount }) =>
				useMarkThreadRead({ threadKey: 'asset:a', unreadCount, enabled: true, markThreadRead }),
			{ initialProps: { unreadCount: 1 } },
		)
		rerender({ unreadCount: 2 })
		expect(markThreadRead).toHaveBeenCalledTimes(1)

		act(() => calls[0]?.(true))
		expect(markThreadRead).toHaveBeenCalledTimes(2)
	})

	it('does not retry in a loop after a failure', () => {
		const markThreadRead = vi.fn((onSettled: (succeeded: boolean) => void) => onSettled(false))
		renderHook(() =>
			useMarkThreadRead({ threadKey: 'asset:a', unreadCount: 2, enabled: true, markThreadRead }),
		)
		expect(markThreadRead).toHaveBeenCalledTimes(1)
	})

	it('does nothing for a caller with no message identity', () => {
		const markThreadRead = vi.fn()
		renderHook(() =>
			useMarkThreadRead({ threadKey: 'asset:a', unreadCount: 3, enabled: false, markThreadRead }),
		)
		expect(markThreadRead).not.toHaveBeenCalled()
	})
})
