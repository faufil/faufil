import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LONG_PRESS_MS, useLongPressMessage } from './use-long-press-message'

// The long press that replaces the hover gestures of a bubble.
function Conversation({ onLongPress }: { onLongPress: (id: string) => void }) {
	const handlers = useLongPressMessage(onLongPress)
	return (
		<section {...handlers}>
			<div data-message-id="m-1">
				<span>Bien reçu</span>
				<button type="button">Photo</button>
			</div>
		</section>
	)
}

const touch = { pointerType: 'touch', clientX: 10, clientY: 10 }

describe('useLongPressMessage', () => {
	beforeEach(() => vi.useFakeTimers())
	afterEach(() => vi.useRealTimers())

	it('opens the menu of the pressed message after a held touch (iOS)', () => {
		const onLongPress = vi.fn()
		render(<Conversation onLongPress={onLongPress} />)
		fireEvent.pointerDown(screen.getByText('Bien reçu'), touch)
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS))
		expect(onLongPress).toHaveBeenCalledWith('m-1')
	})

	it('opens it on the long-press `contextmenu` of Android, without the system menu', () => {
		const onLongPress = vi.fn()
		render(<Conversation onLongPress={onLongPress} />)
		const notPrevented = fireEvent.contextMenu(screen.getByText('Bien reçu'))
		expect(notPrevented).toBe(false)
		expect(onLongPress).toHaveBeenCalledWith('m-1')
	})

	it('leaves a short tap, a scroll and a button inside the bubble alone', () => {
		const onLongPress = vi.fn()
		render(<Conversation onLongPress={onLongPress} />)
		const text = screen.getByText('Bien reçu')
		fireEvent.pointerDown(text, touch)
		fireEvent.pointerUp(text, touch)
		fireEvent.pointerDown(text, touch)
		fireEvent.pointerMove(text, { ...touch, clientY: 40 })
		fireEvent.pointerDown(screen.getByRole('button', { name: 'Photo' }), touch)
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS * 2))
		expect(onLongPress).not.toHaveBeenCalled()
	})
})
