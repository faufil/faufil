import { type PointerEvent, type ReactNode, useRef, useState } from 'react'

// A photo opened on a phone zooms with two fingers, up to 4 times, and moves with one
// once zoomed. Touch only: a mouse keeps the desktop viewer exactly as it was.
const MAX_SCALE = 4

type Point = { x: number; y: number }
type View = { scale: number; x: number; y: number }
const AT_REST: View = { scale: 1, x: 0, y: 0 }

export function clampScale(scale: number): number {
	return Math.min(MAX_SCALE, Math.max(1, scale))
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function usePinchZoom() {
	const [view, setView] = useState<View>(AT_REST)
	const pointers = useRef(new Map<number, Point>())
	const gesture = useRef<{ view: View; distance: number; from: Point } | null>(null)

	function restart() {
		const [a, b] = [...pointers.current.values()]
		gesture.current = a ? { view, distance: a && b ? distance(a, b) : 0, from: a } : null
	}

	function onPointerDown(event: PointerEvent) {
		if (event.pointerType !== 'touch') return
		pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
		restart()
	}

	function onPointerMove(event: PointerEvent) {
		if (!pointers.current.has(event.pointerId) || !gesture.current) return
		pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
		const [a, b] = [...pointers.current.values()]
		const start = gesture.current
		if (a && b && start.distance > 0) {
			const scale = clampScale((start.view.scale * distance(a, b)) / start.distance)
			setView(scale === 1 ? AT_REST : { ...start.view, scale })
		} else if (a && start.view.scale > 1) {
			setView({
				...start.view,
				x: start.view.x + a.x - start.from.x,
				y: start.view.y + a.y - start.from.y,
			})
		}
	}

	function onPointerEnd(event: PointerEvent) {
		pointers.current.delete(event.pointerId)
		restart()
	}

	return {
		onPointerDown,
		onPointerMove,
		onPointerUp: onPointerEnd,
		onPointerCancel: onPointerEnd,
		transform:
			view === AT_REST ? undefined : `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
	}
}

// Without `enabled` (the desktop), the children as they are, with no box around them. Keyed by
// the photo by its caller, so the next photo opens at rest.
export function PinchZoom({ enabled, children }: { enabled: boolean; children: ReactNode }) {
	const { transform, ...handlers } = usePinchZoom()
	if (!enabled) return children
	return (
		<div {...handlers} className="flex size-full touch-none items-center justify-center">
			<div style={{ transform }} className="flex size-full items-center justify-center">
				{children}
			</div>
		</div>
	)
}
