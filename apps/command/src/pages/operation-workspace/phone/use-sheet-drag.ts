import { type PointerEvent, type RefObject, type SyntheticEvent, useRef } from 'react'

import {
	type DragSample,
	SHEET_CSS_HEIGHT,
	type SheetHeight,
	clampSheetPx,
	settleSheet,
	swipeVelocity,
} from './phone-sheet'

// Dragging the phone panel by its handle and its title. During the drag the height is
// written straight on the element: no re-render of the tab under it on every move.

// Under this, a press stays a tap.
const DRAG_SLOP_PX = 6
// The click that follows a drag's release is the drag's, not a tap on the handle.
const CLICK_AFTER_DRAG_MS = 300

const INTERACTIVE =
	'a[href], button, input, select, textarea, label, summary, [contenteditable="true"], ' +
	'[role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="menuitem"], ' +
	'[role="tab"], [role="combobox"], [role="slider"]'

/**
 * A press starts a drag on the handle, or on the part of the panel above its list (title, empty
 * space): not on a control, nor inside anything that scrolls.
 */
export function startsSheetDrag(target: Element, frame: Element): boolean {
	if (target.closest('[data-sheet-handle]')) return true
	for (let el: Element | null = target; el && el !== frame; el = el.parentElement) {
		if (el.matches(INTERACTIVE)) return false
		const { overflowY } = window.getComputedStyle(el)
		if (overflowY === 'auto' || overflowY === 'scroll') return false
	}
	return true
}

type Drag = { startY: number; startPx: number; px: number; moved: boolean; samples: DragSample[] }

export function useSheetDrag(
	frameRef: RefObject<HTMLDivElement | null>,
	onSettle: (height: SheetHeight) => void,
) {
	const drag = useRef<Drag | null>(null)
	const swallowClickUntil = useRef(0)
	const areaPx = () => frameRef.current?.parentElement?.clientHeight ?? 0

	function onPointerDown(event: PointerEvent<HTMLDivElement>) {
		const frame = frameRef.current
		const target = event.target as Element
		if (!frame || !event.isPrimary || event.button !== 0 || !startsSheetDrag(target, frame)) return
		const startPx = frame.offsetHeight
		const sample = { y: event.clientY, t: event.timeStamp }
		drag.current = { startY: event.clientY, startPx, px: startPx, moved: false, samples: [sample] }
		// Taken now, on the element touched: taken later, the finger leaves it and the drag is lost.
		target.setPointerCapture?.(event.pointerId)
	}

	function onPointerMove(event: PointerEvent<HTMLDivElement>) {
		const current = drag.current
		const frame = frameRef.current
		if (!current || !frame) return
		const dy = current.startY - event.clientY
		if (!current.moved && Math.abs(dy) < DRAG_SLOP_PX) return
		current.moved = true
		current.samples = [...current.samples.slice(-9), { y: event.clientY, t: event.timeStamp }]
		current.px = clampSheetPx(current.startPx + dy, areaPx())
		frame.dataset.dragging = ''
		frame.style.height = `${current.px}px`
	}

	function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
		const current = drag.current
		const frame = frameRef.current
		drag.current = null
		if (!current?.moved || !frame) return
		swallowClickUntil.current = event.timeStamp + CLICK_AFTER_DRAG_MS
		// The release counts: a finger that stopped before lifting is no swipe.
		const velocity = swipeVelocity([...current.samples, { y: event.clientY, t: event.timeStamp }])
		const next = settleSheet({ px: current.px, velocity, areaPx: areaPx() })
		delete frame.dataset.dragging
		// Set here too: React leaves the style alone when the height comes back to where it was.
		frame.style.height = SHEET_CSS_HEIGHT[next]
		onSettle(next)
	}

	function onClickCapture(event: SyntheticEvent) {
		if (event.timeStamp > swallowClickUntil.current) return
		swallowClickUntil.current = 0
		event.stopPropagation()
		event.preventDefault()
	}

	return {
		onPointerDown,
		onPointerMove,
		onPointerUp: onPointerEnd,
		onPointerCancel: onPointerEnd,
		onClickCapture,
	}
}
