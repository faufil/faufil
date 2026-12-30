import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react'

const MARGIN = 8

// Where a menu opened at (x, y) fits: past the right or bottom edge it opens on the other
// side of the pointer, and never closer than 8 px to the window's edge.
export function placeInView(
	at: { x: number; y: number },
	size: { width: number; height: number },
	view: { width: number; height: number },
): { left: number; top: number } {
	const fit = (from: number, length: number, room: number) => {
		const start = from + length > room - MARGIN ? from - length : from
		return Math.max(MARGIN, Math.min(start, room - length - MARGIN))
	}
	return { left: fit(at.x, size.width, view.width), top: fit(at.y, size.height, view.height) }
}

// The menu's ref and position, measured before the first paint.
export function useMenuInView(x: number, y: number) {
	const ref = useRef<HTMLDivElement>(null)
	const [style, setStyle] = useState<CSSProperties>({ left: x, top: y })
	useLayoutEffect(() => {
		const rect = ref.current?.getBoundingClientRect()
		const view = { width: window.innerWidth, height: window.innerHeight }
		setStyle(rect ? placeInView({ x, y }, rect, view) : { left: x, top: y })
	}, [x, y])
	return { ref, style }
}
