import { type PointerEvent, useRef } from 'react'

// On a phone, a long press on a bubble opens its menu, in place of the
// gestures shown on hover. Delegated from the conversation: the bubbles themselves are the
// desktop's and stay as they are. Android also fires `contextmenu` on a long press; iOS does
// not, hence the timer. A finger that moves is scrolling, not pressing.
export const LONG_PRESS_MS = 500
const MOVE_TOLERANCE_PX = 10

function messageIdAt(target: EventTarget | null): string | null {
	if (!(target instanceof Element)) return null
	// A button or a link inside the bubble keeps its own tap.
	if (target.closest('button, a, input, textarea')) return null
	return target.closest<HTMLElement>('[data-message-id]')?.dataset.messageId ?? null
}

export function useLongPressMessage(onLongPress: (messageId: string) => void) {
	const timer = useRef<number | null>(null)
	const start = useRef<{ x: number; y: number } | null>(null)

	function cancel() {
		if (timer.current !== null) window.clearTimeout(timer.current)
		timer.current = null
		start.current = null
	}

	return {
		onPointerDown(event: PointerEvent) {
			const id = messageIdAt(event.target)
			if (!id || event.pointerType === 'mouse') return
			start.current = { x: event.clientX, y: event.clientY }
			timer.current = window.setTimeout(() => {
				cancel()
				onLongPress(id)
			}, LONG_PRESS_MS)
		},
		onPointerMove(event: PointerEvent) {
			const from = start.current
			if (!from) return
			const moved = Math.hypot(event.clientX - from.x, event.clientY - from.y)
			if (moved > MOVE_TOLERANCE_PX) cancel()
		},
		onPointerUp: cancel,
		onPointerCancel: cancel,
		onContextMenu(event: React.MouseEvent) {
			const id = messageIdAt(event.target)
			if (!id) return
			event.preventDefault()
			cancel()
			onLongPress(id)
		},
	}
}
