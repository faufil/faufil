import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { SELF_MARKER_SOURCE_ID } from '../lib/self-marker-feature'
import {
	DESTINATION_LAT,
	DESTINATION_LON,
	GeoJSONSource,
	mockData,
	readingFixture,
	renderMapScreen,
	tree,
} from './MapScreen.test-harness'

describe('MapScreen self-marker position animation via GeoJSONSource+SymbolLayer', () => {
	beforeEach(() => {
		jest.useFakeTimers()
	})

	afterEach(() => {
		jest.useRealTimers()
	})

	function selfMarkerCoordinates(renderer: TestRenderer.ReactTestRenderer) {
		return renderer.root
			.findAllByType(GeoJSONSource)
			.find((el) => el.props.id === SELF_MARKER_SOURCE_ID)?.props.data.features[0]?.geometry
			.coordinates
	}

	// React 18 batches every state update triggered synchronously within one
	// `act()` callback and only commits a render once that callback returns —
	// advancing a large span of fake time in a single `jest.advanceTimersByTime`
	// call fires this screen's position-update timer (and `useAnimatedPosition`'s
	// own internal tween listener) many times *without* an intervening commit,
	// so a ref this screen reads back inside a later tick (`selfMarkerPositionRef`)
	// never actually observes an intermediate value that way. Advancing in small
	// steps, each its own `act()` call, gives React a chance to commit between
	// them — the same reason production code (real animation frames, not a
	// synchronous test loop) doesn't hit this at all.
	async function advanceTimersInSteps(totalMs: number, stepMs = 20) {
		let remaining = totalMs
		while (remaining > 0) {
			const step = Math.min(stepMs, remaining)
			await act(() => {
				jest.advanceTimersByTime(step)
			})
			remaining -= step
		}
	}

	it('renders the self marker at the first known reading immediately', async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		expect(selfMarkerCoordinates(renderer)).toEqual([DESTINATION_LON, DESTINATION_LAT])
	})

	it('animates toward a new reading instead of snapping the marker straight to it, flushed by the ~10Hz update timer', async () => {
		const { renderer, queryClient } = await renderMapScreen(readingFixture())

		// Offsets the new reading from mount time on purpose: the position-
		// update timer's own fixed 100ms schedule starts at mount, and its
		// period happens to equal `useAnimatedPosition`'s own 100ms tween
		// duration (both independently chosen) — updating the
		// reading right at t=0 would make the tween's completion and the
		// timer's own first tick coincide, so this test would only ever be
		// able to observe the timer's *first* tick at the tween's *exact*
		// completion, never a genuine mid-flight sample.
		await advanceTimersInSteps(40)
		await act(() => {
			renderer.update(
				tree(queryClient, readingFixture({ lat: DESTINATION_LAT + 0.01, lon: DESTINATION_LON })),
			)
		})
		// Crosses the update timer's next tick (t=100ms from mount), which
		// lands 60ms into the tween's own 100ms run (started at t=40) — a
		// genuine mid-flight sample.
		await advanceTimersInSteps(70)

		const midway = selfMarkerCoordinates(renderer)
		expect(midway).not.toEqual([DESTINATION_LON, DESTINATION_LAT])
		expect(midway).not.toEqual([DESTINATION_LON, DESTINATION_LAT + 0.01])
	})

	it('reaches the exact new reading once the animation finishes and a later timer tick flushes it', async () => {
		const { renderer, queryClient } = await renderMapScreen(readingFixture())

		await act(() => {
			renderer.update(
				tree(queryClient, readingFixture({ lat: DESTINATION_LAT + 0.01, lon: DESTINATION_LON })),
			)
		})
		await advanceTimersInSteps(300)

		expect(selfMarkerCoordinates(renderer)).toEqual([DESTINATION_LON, DESTINATION_LAT + 0.01])
	})

	// /Sentry FIELD-2 — the literal recurrence this ticket exists for: these two
	// timers were an earlier fix, but a real background OOM still happened after it
	// shipped. This is the acceptance criterion's own "no tick while backgrounded, an
	// immediate one on return" check, at the screen level rather than the helper's.
	describe('backgrounding', () => {
		it('freezes the rendered self marker while backgrounded, even as new readings keep arriving', async () => {
			const { renderer, queryClient } = await renderMapScreen(readingFixture())
			const before = selfMarkerCoordinates(renderer)

			mockData.appActive = false
			await act(() => {
				renderer.update(
					tree(queryClient, readingFixture({ lat: DESTINATION_LAT + 0.01, lon: DESTINATION_LON })),
				)
			})
			await advanceTimersInSteps(1000)

			expect(selfMarkerCoordinates(renderer)).toEqual(before)
		})

		it('shows the current reading immediately on returning to foreground, with no tween from the pre-background spot', async () => {
			mockData.appActive = false
			const { renderer, queryClient } = await renderMapScreen(readingFixture())

			await act(() => {
				renderer.update(
					tree(queryClient, readingFixture({ lat: DESTINATION_LAT + 0.01, lon: DESTINATION_LON })),
				)
			})
			await advanceTimersInSteps(1000)
			expect(selfMarkerCoordinates(renderer)).toEqual([DESTINATION_LON, DESTINATION_LAT])

			mockData.appActive = true
			await act(() => {
				renderer.update(
					tree(queryClient, readingFixture({ lat: DESTINATION_LAT + 0.01, lon: DESTINATION_LON })),
				)
			})
			// Exact from the very next render — no `advanceTimersInSteps` needed:
			// `useAnimatedPosition` already snapped to it while backgrounded, and the
			// screen's own refresh timer fires immediately on returning to foreground.
			expect(selfMarkerCoordinates(renderer)).toEqual([DESTINATION_LON, DESTINATION_LAT + 0.01])
		})
	})
})
