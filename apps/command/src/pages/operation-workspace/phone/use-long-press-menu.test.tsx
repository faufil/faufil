import { act, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LONG_PRESS_MS, useLongPressMenu, usePoiTapMenu } from './use-long-press-menu'

// Safari on iPhone sends no `contextmenu`: a held finger stands in for it.

function Harness({
	enabled = true,
	onMenu,
}: { enabled?: boolean; onMenu: (e: MouseEvent) => void }) {
	const ref = useRef<HTMLDivElement>(null)
	useLongPressMenu(ref, enabled)
	return (
		<div ref={ref}>
			<button
				type="button"
				data-testid="target"
				onContextMenu={(event) => onMenu(event.nativeEvent)}
				onClick={() => onMenu(new MouseEvent('click'))}
			/>
		</div>
	)
}

function pointer(type: string, target: Element, init: Partial<PointerEventInit> = {}) {
	// jsdom has no PointerEvent: a MouseEvent carrying the two fields the hook reads.
	const event = new MouseEvent(type, {
		bubbles: true,
		cancelable: true,
		clientX: 100,
		clientY: 200,
		...init,
	})
	Object.assign(event, { pointerType: init.pointerType ?? 'touch', pointerId: init.pointerId ?? 1 })
	target.dispatchEvent(event)
}

describe('useLongPressMenu', () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})
	afterEach(() => {
		vi.useRealTimers()
	})

	function setup(enabled = true) {
		const onMenu = vi.fn()
		const { getByTestId } = render(<Harness enabled={enabled} onMenu={onMenu} />)
		return { onMenu, target: getByTestId('target') }
	}

	it('opens the menu where the finger is held', () => {
		const { onMenu, target } = setup()
		pointer('pointerdown', target)
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS))
		expect(onMenu).toHaveBeenCalledTimes(1)
		const event = onMenu.mock.calls[0]?.[0] as MouseEvent
		expect(event.type).toBe('contextmenu')
		expect([event.clientX, event.clientY]).toEqual([100, 200])
	})

	it('does nothing for a short tap', () => {
		const { onMenu, target } = setup()
		pointer('pointerdown', target)
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS - 100))
		pointer('pointerup', target)
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS))
		expect(onMenu).not.toHaveBeenCalled()
	})

	it('does nothing while the map is dragged', () => {
		const { onMenu, target } = setup()
		pointer('pointerdown', target)
		pointer('pointermove', target, { clientX: 130, clientY: 200 })
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS))
		expect(onMenu).not.toHaveBeenCalled()
	})

	it('keeps the press through a small tremor of the finger', () => {
		const { onMenu, target } = setup()
		pointer('pointerdown', target)
		pointer('pointermove', target, { clientX: 104, clientY: 203 })
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS))
		expect(onMenu).toHaveBeenCalledTimes(1)
	})

	it('does nothing during a pinch zoom', () => {
		const { onMenu, target } = setup()
		pointer('pointerdown', target)
		pointer('pointerdown', target, { pointerId: 2, clientX: 160 })
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS))
		expect(onMenu).not.toHaveBeenCalled()
	})

	it('ignores a mouse, which has its own right click', () => {
		const { onMenu, target } = setup()
		pointer('pointerdown', target, { pointerType: 'mouse' })
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS))
		expect(onMenu).not.toHaveBeenCalled()
	})

	it('swallows the click that follows the lifted finger', () => {
		const { onMenu, target } = setup()
		pointer('pointerdown', target)
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS))
		pointer('pointerup', target)
		target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
		expect(onMenu).toHaveBeenCalledTimes(1)
		// The next tap is a tap again.
		act(() => vi.advanceTimersByTime(1000))
		target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
		expect(onMenu).toHaveBeenCalledTimes(2)
	})

	it('opens the menu once where the browser has its own (Android)', () => {
		const { onMenu, target } = setup()
		pointer('pointerdown', target)
		// A trusted event can't be built in a test: the hook treats one it did not send as native.
		const native = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
		target.dispatchEvent(native)
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS))
		expect(onMenu).toHaveBeenCalledTimes(1)
		expect(onMenu.mock.calls[0]?.[0]).not.toBe(native)
		expect(native.defaultPrevented).toBe(true)
	})

	it('hands the map canvas its own right click, at the finger', () => {
		const onCanvasMenu = vi.fn()
		function CanvasHarness() {
			const ref = useRef<HTMLDivElement>(null)
			useLongPressMenu(ref, true, onCanvasMenu)
			return (
				<div ref={ref}>
					<div className="maplibregl-canvas-container">
						<canvas data-testid="canvas" />
					</div>
				</div>
			)
		}
		const { getByTestId } = render(<CanvasHarness />)
		const canvas = getByTestId('canvas')
		const sent = vi.fn()
		canvas.addEventListener('contextmenu', sent)
		pointer('pointerdown', canvas)
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS))
		expect(onCanvasMenu).toHaveBeenCalledWith(100, 200)
		expect(sent).not.toHaveBeenCalled()
	})

	it('sends a marker its own right click, though MapLibre mounts it in the canvas container', () => {
		const onCanvasMenu = vi.fn()
		const onMarkerMenu = vi.fn()
		function MarkerHarness() {
			const ref = useRef<HTMLDivElement>(null)
			useLongPressMenu(ref, true, onCanvasMenu)
			return (
				<div ref={ref}>
					<div className="maplibregl-canvas-container">
						<canvas />
						<div className="maplibregl-marker">
							<button type="button" data-testid="marker" onContextMenu={onMarkerMenu}>
								<span data-testid="marker-icon" />
							</button>
						</div>
					</div>
				</div>
			)
		}
		const { getByTestId } = render(<MarkerHarness />)
		pointer('pointerdown', getByTestId('marker-icon'))
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS))
		expect(onMarkerMenu).toHaveBeenCalledTimes(1)
		expect(onCanvasMenu).not.toHaveBeenCalled()
	})

	it('lets a new touch through at once, even right after the menu opened', () => {
		const { onMenu, target } = setup()
		pointer('pointerdown', target)
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS))
		pointer('pointerup', target)
		// No click came after the hold: the next tap is a menu entry.
		pointer('pointerdown', target)
		target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
		expect(onMenu).toHaveBeenCalledTimes(2)
	})

	it('does nothing on the desktop', () => {
		const { onMenu, target } = setup(false)
		pointer('pointerdown', target)
		act(() => vi.advanceTimersByTime(LONG_PRESS_MS))
		expect(onMenu).not.toHaveBeenCalled()
	})
})

function PoiHarness({ onMenu }: { onMenu: (e: MouseEvent) => void }) {
	const ref = useRef<HTMLDivElement>(null)
	usePoiTapMenu(ref, true)
	return (
		<div ref={ref}>
			<button type="button" data-poi-id="poi-1" onContextMenu={(e) => onMenu(e.nativeEvent)}>
				<span data-testid="poi-icon" />
			</button>
			<button type="button" data-testid="other" onContextMenu={(e) => onMenu(e.nativeEvent)} />
		</div>
	)
}

describe('usePoiTapMenu', () => {
	it('opens the POI menu, with its summary, when a POI is touched', () => {
		const onMenu = vi.fn()
		const { getByTestId } = render(<PoiHarness onMenu={onMenu} />)
		const click = new MouseEvent('click', {
			bubbles: true,
			cancelable: true,
			clientX: 5,
			clientY: 6,
		})
		getByTestId('poi-icon').dispatchEvent(click)
		expect(onMenu).toHaveBeenCalledTimes(1)
		expect((onMenu.mock.calls[0]?.[0] as MouseEvent).clientX).toBe(5)
		expect(click.defaultPrevented).toBe(true)
	})

	it('leaves a tap elsewhere alone', () => {
		const onMenu = vi.fn()
		const { getByTestId } = render(<PoiHarness onMenu={onMenu} />)
		getByTestId('other').dispatchEvent(new MouseEvent('click', { bubbles: true }))
		expect(onMenu).not.toHaveBeenCalled()
	})
})
