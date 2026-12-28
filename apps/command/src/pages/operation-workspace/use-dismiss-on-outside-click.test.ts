import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useDismissOnOutsideClick } from './use-dismiss-on-outside-click'

describe('useDismissOnOutsideClick', () => {
	it('does not attach a listener while inactive', () => {
		const onDismiss = vi.fn()
		renderHook(() => useDismissOnOutsideClick(null, onDismiss))
		window.dispatchEvent(new MouseEvent('click'))
		expect(onDismiss).not.toHaveBeenCalled()
	})

	it('calls onDismiss on any window click once active', () => {
		const onDismiss = vi.fn()
		renderHook(() => useDismissOnOutsideClick({ x: 1, y: 2 }, onDismiss))
		window.dispatchEvent(new MouseEvent('click'))
		expect(onDismiss).toHaveBeenCalledOnce()
	})

	it('removes the listener once inactive again', () => {
		const onDismiss = vi.fn()
		const { rerender } = renderHook(({ active }) => useDismissOnOutsideClick(active, onDismiss), {
			initialProps: { active: { x: 1, y: 2 } as unknown },
		})
		rerender({ active: null })
		window.dispatchEvent(new MouseEvent('click'))
		expect(onDismiss).not.toHaveBeenCalled()
	})

	it('removes the listener on unmount', () => {
		const onDismiss = vi.fn()
		const { unmount } = renderHook(() => useDismissOnOutsideClick({ x: 1, y: 2 }, onDismiss))
		unmount()
		window.dispatchEvent(new MouseEvent('click'))
		expect(onDismiss).not.toHaveBeenCalled()
	})
})
