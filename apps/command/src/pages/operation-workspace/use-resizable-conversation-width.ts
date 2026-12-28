import { useCallback, useEffect, useRef, useState } from 'react'

import {
	CONVERSATION_WIDTH_KEYBOARD_STEP_PX,
	DEFAULT_CONVERSATION_WIDTH_PX,
	clampConversationWidthPx,
	loadConversationWidthPx,
	persistConversationWidthPx,
} from './messages-layout'
import { messagesLayout } from './messages-map-fold'
import { useMessagesRowWidths } from './use-messages-map-fold'

function getInitialWidthPx(): number {
	if (typeof window === 'undefined') return DEFAULT_CONVERSATION_WIDTH_PX
	return loadConversationWidthPx(window.localStorage)
}

interface DragState {
	startClientX: number
	startWidthPx: number
	latestClientX: number
	rafId: number | null
}

// The conversation|map poignée (`role="separator"`): drag, arrow keys, double-click to
// reset. The arithmetic (messages-layout.ts, messages-map-fold.ts) is the tested part.
// The stored width is the operator's choice, clamped on each render: it comes back on a wider window.
export function useResizableConversationWidth() {
	const rootRef = useRef<HTMLDivElement>(null)
	const [desiredWidthPx, setDesiredWidthPx] = useState<number>(getInitialWidthPx)
	const [isDragging, setIsDragging] = useState(false)
	const dragRef = useRef<DragState | null>(null)
	const { windowPx, rowPx } = useMessagesRowWidths(rootRef)
	const layout = messagesLayout(desiredWidthPx, windowPx, rowPx)
	const conversationWidthPx = clampConversationWidthPx(desiredWidthPx, windowPx)

	useEffect(() => {
		if (typeof window === 'undefined') return
		persistConversationWidthPx(window.localStorage, desiredWidthPx)
	}, [desiredWidthPx])

	const applyWidthPx = useCallback((desiredPx: number) => {
		setDesiredWidthPx(clampConversationWidthPx(desiredPx, window.innerWidth))
	}, [])

	// Scheduled on `requestAnimationFrame` so the map (flex-1, watched by its own ResizeObserver)
	// resizes on every frame of the drag. Reads the *latest* clientX when the frame runs:
	// a fast drag firing several pointermove events between two frames must not lag behind.
	const handlePointerMove = useCallback(
		(event: PointerEvent) => {
			const drag = dragRef.current
			if (!drag) return
			drag.latestClientX = event.clientX
			if (drag.rafId !== null) return
			drag.rafId = requestAnimationFrame(() => {
				const current = dragRef.current
				if (!current) return
				current.rafId = null
				applyWidthPx(current.startWidthPx + (current.latestClientX - current.startClientX))
			})
		},
		[applyWidthPx],
	)

	const endDrag = useCallback(() => {
		const drag = dragRef.current
		if (drag?.rafId !== null && drag?.rafId !== undefined) cancelAnimationFrame(drag.rafId)
		dragRef.current = null
		setIsDragging(false)
		window.removeEventListener('pointermove', handlePointerMove)
		window.removeEventListener('pointerup', endDrag)
	}, [handlePointerMove])

	const handlePointerDown = useCallback(
		(event: React.PointerEvent) => {
			event.preventDefault()
			dragRef.current = {
				startClientX: event.clientX,
				startWidthPx: conversationWidthPx,
				latestClientX: event.clientX,
				rafId: null,
			}
			setIsDragging(true)
			window.addEventListener('pointermove', handlePointerMove)
			window.addEventListener('pointerup', endDrag)
		},
		[conversationWidthPx, handlePointerMove, endDrag],
	)

	// Cleanup on unmount mid-drag (leaving the tab, mouse still down): the listeners would leak.
	useEffect(() => endDrag, [endDrag])

	// WAI-ARIA separator pattern: the arrow keys nudge it, on the axis a drag moves it along.
	const handleKeyDown = useCallback(
		(event: React.KeyboardEvent) => {
			if (event.key === 'ArrowLeft') {
				event.preventDefault()
				applyWidthPx(conversationWidthPx - CONVERSATION_WIDTH_KEYBOARD_STEP_PX)
			} else if (event.key === 'ArrowRight') {
				event.preventDefault()
				applyWidthPx(conversationWidthPx + CONVERSATION_WIDTH_KEYBOARD_STEP_PX)
			}
		},
		[conversationWidthPx, applyWidthPx],
	)

	const handleDoubleClick = useCallback(() => {
		applyWidthPx(DEFAULT_CONVERSATION_WIDTH_PX)
	}, [applyWidthPx])

	return {
		rootRef,
		layout,
		conversationWidthPx,
		isDragging,
		handlePointerDown,
		handleKeyDown,
		handleDoubleClick,
	}
}
