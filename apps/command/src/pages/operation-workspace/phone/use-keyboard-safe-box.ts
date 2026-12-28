import { type CSSProperties, type RefObject, useEffect, useState } from 'react'

// The open conversation sits in the visible part of the screen. On iOS, and on Android
// since Chrome 108, the keyboard covers the page instead of shrinking it: only the visual
// viewport knows what is left, so the box takes its height and follows its scroll.
export function useKeyboardSafeBox(): CSSProperties | undefined {
	const [box, setBox] = useState<{ top: number; height: number } | null>(null)
	useEffect(() => {
		const viewport = window.visualViewport
		if (!viewport) return
		const update = () => setBox({ top: viewport.offsetTop, height: viewport.height })
		update()
		viewport.addEventListener('resize', update)
		viewport.addEventListener('scroll', update)
		return () => {
			viewport.removeEventListener('resize', update)
			viewport.removeEventListener('scroll', update)
		}
	}, [])
	return box ? { top: box.top, height: box.height, bottom: 'auto' } : undefined
}

const NEAR_BOTTOM_PX = 80

// When the box shrinks (the keyboard opens), a conversation read at its bottom stays there, so
// the last message is still above the field. The log is the transcript's (`role="log"`).
export function useKeepLatestInView(boxRef: RefObject<HTMLElement | null>) {
	useEffect(() => {
		const box = boxRef.current
		if (!box) return
		let atBottom = true
		const log = () => box.querySelector<HTMLElement>('[role="log"]')
		const onScroll = (event: Event) => {
			const el = event.target
			if (!(el instanceof HTMLElement) || el.getAttribute('role') !== 'log') return
			atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX
		}
		const observer = new ResizeObserver(() => {
			const el = log()
			if (el && atBottom) el.scrollTop = el.scrollHeight
		})
		observer.observe(box)
		box.addEventListener('scroll', onScroll, true)
		return () => {
			observer.disconnect()
			box.removeEventListener('scroll', onScroll, true)
		}
	}, [boxRef])
}
