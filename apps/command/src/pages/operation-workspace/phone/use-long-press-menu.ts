import { type RefObject, useEffect } from 'react'

// On a phone, a held finger opens the menus the right click opens on the
// desktop: on the map, a Moyen, a POI or a Zone. Safari on iPhone sends no `contextmenu`, so the
// hook sends one itself, at the finger, to what is under it. Every existing right-click handler
// (React's on the markers, MapLibre's on the canvas) then runs unchanged. Android sends its own:
// the hook swallows it and sends its own at once, so the menu opens once, the same way everywhere.
// On the map's canvas MapLibre does not take a sent `contextmenu` (and ignores any after a touch
// pan or pinch): `onCanvasMenu` hands it the map's own event instead (use-phone-map-gestures.ts).

export const LONG_PRESS_MS = 500
// A finger never holds perfectly still. Beyond this, it is dragging the map.
const MOVE_TOLERANCE_PX = 10
// Lifting the finger after the menu opened sends a click, which would close it or select a Moyen.
const SWALLOW_CLICK_MS = 700

type Press = { pointerId: number; x: number; y: number; target: EventTarget | null }

const sent = new WeakSet<Event>()

/** Where the map takes its right click: the canvas, in screen pixels. */
export type CanvasMenu = (x: number, y: number) => void

/** Sends the right click the desktop would have, at `x`, `y`, to `target`. */
function sendMenu(target: Element, x: number, y: number, onCanvasMenu?: CanvasMenu) {
	// The canvas itself, not anything in its container: MapLibre mounts the markers there too, and a
	// Moyen or a POI takes the sent `contextmenu` with its own React handler.
	if (onCanvasMenu && target.matches('.maplibregl-canvas-container > canvas')) {
		return onCanvasMenu(x, y)
	}
	const init = { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 }
	const event = new MouseEvent('contextmenu', init)
	sent.add(event)
	target.dispatchEvent(event)
}

/** Swallows the click the lifted finger sends, until the returned stop or a short while. */
function swallowNextClick(): () => void {
	const swallow = (click: MouseEvent) => {
		click.preventDefault()
		click.stopPropagation()
	}
	window.addEventListener('click', swallow, { capture: true, once: true })
	const stop = () => {
		clearTimeout(until)
		window.removeEventListener('click', swallow, { capture: true })
	}
	const until = setTimeout(stop, SWALLOW_CLICK_MS)
	return stop
}

export function useLongPressMenu(
	ref: RefObject<HTMLElement | null>,
	enabled: boolean,
	onCanvasMenu?: CanvasMenu,
) {
	useEffect(() => {
		const root = ref.current
		if (!enabled || !root) return
		let press: Press | null = null
		let timer: ReturnType<typeof setTimeout> | undefined
		let fired = false
		let stopSwallowing = () => {}
		const touches = new Set<number>()

		const cancel = () => {
			clearTimeout(timer)
			press = null
		}
		const fire = () => {
			clearTimeout(timer)
			if (!press || !(press.target instanceof Element) || !press.target.isConnected) return
			fired = true
			sendMenu(press.target, press.x, press.y, onCanvasMenu)
			press = null
		}
		const onDown = (event: PointerEvent) => {
			if (event.pointerType !== 'touch') return
			stopSwallowing() // A new touch is a new gesture: its tap goes through.
			touches.add(event.pointerId)
			fired = false
			// A second finger is a pinch or a rotation, never a long press.
			if (touches.size > 1) return cancel()
			press = {
				pointerId: event.pointerId,
				x: event.clientX,
				y: event.clientY,
				target: event.target,
			}
			timer = setTimeout(fire, LONG_PRESS_MS)
		}
		const onMove = (event: PointerEvent) => {
			if (!press || event.pointerId !== press.pointerId) return
			const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y)
			if (moved > MOVE_TOLERANCE_PX) cancel()
		}
		const onUp = (event: PointerEvent) => {
			touches.delete(event.pointerId)
			if (press?.pointerId === event.pointerId) cancel()
			if (!fired) return
			fired = false
			stopSwallowing = swallowNextClick()
		}
		const onNativeMenu = (event: MouseEvent) => {
			if (sent.has(event) || (!press && !fired)) return
			// Android's own, during the hold: MapLibre may ignore it, ours opens the menu instead.
			event.preventDefault()
			event.stopPropagation()
			if (press) fire()
		}

		root.addEventListener('pointerdown', onDown, true)
		root.addEventListener('pointermove', onMove, true)
		root.addEventListener('pointerup', onUp, true)
		root.addEventListener('pointercancel', onUp, true)
		root.addEventListener('contextmenu', onNativeMenu, true)
		return () => {
			cancel()
			stopSwallowing()
			root.removeEventListener('pointerdown', onDown, true)
			root.removeEventListener('pointermove', onMove, true)
			root.removeEventListener('pointerup', onUp, true)
			root.removeEventListener('pointercancel', onUp, true)
			root.removeEventListener('contextmenu', onNativeMenu, true)
		}
	}, [ref, enabled, onCanvasMenu])
}

// Touching a POI opens its menu, headed by a short summary (map-context-menu.tsx): on a
// phone a POI has no list row at hand to read it from. A Moyen keeps its own tap.
export function usePoiTapMenu(ref: RefObject<HTMLElement | null>, enabled: boolean) {
	useEffect(() => {
		const root = ref.current
		if (!enabled || !root) return
		const onClick = (event: MouseEvent) => {
			const poi = (event.target as Element | null)?.closest?.('[data-poi-id]')
			if (!poi || !root.contains(poi)) return
			event.preventDefault()
			// Stops the click here, before the window listener that closes the menus sees it.
			event.stopPropagation()
			sendMenu(poi, event.clientX, event.clientY)
		}
		root.addEventListener('click', onClick, true)
		return () => root.removeEventListener('click', onClick, true)
	}, [ref, enabled])
}
