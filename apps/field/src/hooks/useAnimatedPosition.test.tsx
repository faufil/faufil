import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

// /Sentry FIELD-2 — same seam/rationale as MapScreen.test.tsx's own mock: the
// AppState default under Jest leaves the hook's tween disabled, so the foreground
// tests below need it pinned to `true`; the background-specific behavior gets its own
// describe block with its own value.
let mockAppActive = true
jest.mock('./useAppStateActive', () => ({
	useAppStateActive: () => mockAppActive,
}))

import { type LatLon, useAnimatedPosition } from './useAnimatedPosition'

const START: LatLon = { lat: 45.75, lon: 4.85 }
const NEXT: LatLon = { lat: 45.751, lon: 4.851 }
const THIRD: LatLon = { lat: 45.752, lon: 4.852 }

let hookResult: LatLon | null

function Probe({ target }: { target: LatLon | null }) {
	hookResult = useAnimatedPosition(target)
	return null
}

function renderProbe(target: LatLon | null) {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(createElement(Probe, { target }))
	})
	return renderer
}

beforeEach(() => {
	jest.useFakeTimers()
	mockAppActive = true
})

afterEach(() => {
	jest.useRealTimers()
})

describe('useAnimatedPosition', () => {
	it('renders the first target immediately, with nothing to ease from', () => {
		renderProbe(START)

		expect(hookResult).toEqual(START)
	})

	it('returns null while no target is known yet', () => {
		renderProbe(null)

		expect(hookResult).toBeNull()
	})

	it('animates toward a new target rather than snapping to it immediately', () => {
		const renderer = renderProbe(START)

		act(() => {
			renderer.update(createElement(Probe, { target: NEXT }))
		})
		act(() => {
			jest.advanceTimersByTime(50)
		})

		expect(hookResult).not.toEqual(START)
		expect(hookResult).not.toEqual(NEXT)
	})

	it('reaches the exact target once the animation duration has fully elapsed', () => {
		const renderer = renderProbe(START)

		act(() => {
			renderer.update(createElement(Probe, { target: NEXT }))
		})
		act(() => {
			jest.advanceTimersByTime(200)
		})

		expect(hookResult).toEqual(NEXT)
	})

	it('redirects smoothly to a second target that arrives before the first animation finishes, rather than stacking or jumping back', () => {
		const renderer = renderProbe(START)

		act(() => {
			renderer.update(createElement(Probe, { target: NEXT }))
		})
		act(() => {
			jest.advanceTimersByTime(50)
		})
		const midway = hookResult
		expect(midway).not.toBeNull()

		act(() => {
			renderer.update(createElement(Probe, { target: THIRD }))
		})
		// The very next tick continues from wherever the first animation had
		// gotten to, not from START and not from NEXT.
		act(() => {
			jest.advanceTimersByTime(1)
		})
		expect(hookResult).not.toEqual(midway)
		expect(hookResult).not.toEqual(START)

		act(() => {
			jest.advanceTimersByTime(200)
		})
		expect(hookResult).toEqual(THIRD)
	})

	it('clears the displayed position once the target is lost', () => {
		const renderer = renderProbe(START)

		act(() => {
			renderer.update(createElement(Probe, { target: null }))
		})

		expect(hookResult).toBeNull()
	})
})

// /Sentry FIELD-2 — called at MapScreen.tsx:1299 on every GPS fix, including in the
// background. A real tween there used to keep an `addListener`-driven re-render firing
// per animation frame for a marker nobody could see.
describe('useAnimatedPosition backgrounding', () => {
	it('snaps straight to a new target while backgrounded, instead of tweening', () => {
		const renderer = renderProbe(START)
		mockAppActive = false

		act(() => {
			renderer.update(createElement(Probe, { target: NEXT }))
		})

		// No tween in flight to advance — the value is already exact.
		expect(hookResult).toEqual(NEXT)
	})

	it('shows the current position immediately on returning to foreground, with no tween from the pre-background spot', () => {
		mockAppActive = false
		const renderer = renderProbe(START)

		act(() => {
			renderer.update(createElement(Probe, { target: NEXT }))
		})
		expect(hookResult).toEqual(NEXT)

		mockAppActive = true
		act(() => {
			renderer.update(createElement(Probe, { target: NEXT }))
		})
		// Already exact the instant foreground returns — no `advanceTimersByTime` needed.
		expect(hookResult).toEqual(NEXT)
	})
})
