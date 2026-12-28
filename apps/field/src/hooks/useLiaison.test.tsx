import { createElement } from 'react'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { type LiaisonState, initialLiaisonState, reduceLiaison } from '../lib/liaison'
import { useLiaisonBannerVisible, useLiaisonDurationMs } from './useLiaison'

// `useLiaisonDurationMs`'s 10s beat now goes through
// `useIntervalWhenActive`, foreground by default here so every pre-existing test below
// keeps its original meaning; the background-specific behavior gets its own describe
// block further down.
let mockAppActive = true
jest.mock('./useAppStateActive', () => ({
	useAppStateActive: () => mockAppActive,
}))

function Probe({ state, active = true }: { state: LiaisonState; active?: boolean }) {
	const visible = useLiaisonBannerVisible(state)
	const downForMs = useLiaisonDurationMs(state, active)
	return createElement(Text, null, `${visible}|${downForMs ?? 'null'}`)
}

function renderProbe(state: LiaisonState, active?: boolean) {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(createElement(Probe, { state, active }))
	})
	return renderer
}

function updateProbe(
	renderer: TestRenderer.ReactTestRenderer,
	state: LiaisonState,
	active?: boolean,
) {
	act(() => {
		renderer.update(createElement(Probe, { state, active }))
	})
}

function readProbe(renderer: TestRenderer.ReactTestRenderer): {
	visible: boolean
	downForMs: number | null
} {
	const text = renderer.root.findByType(Text).props.children as string
	const [visible, downForMs] = text.split('|')
	return { visible: visible === 'true', downForMs: downForMs === 'null' ? null : Number(downForMs) }
}

beforeEach(() => {
	jest.useFakeTimers()
	jest.setSystemTime(new Date('2026-08-18T10:00:00Z'))
	mockAppActive = true
})

afterEach(() => {
	jest.useRealTimers()
})

describe('useLiaisonBannerVisible', () => {
	it('stays hidden for a hole shorter than the grace delay', () => {
		let state = initialLiaisonState()
		state = reduceLiaison(state, {
			type: 'transport',
			online: false,
			at: new Date('2026-08-18T10:00:00Z'),
		})
		const renderer = renderProbe(state)
		expect(readProbe(renderer).visible).toBe(false)

		act(() => {
			jest.advanceTimersByTime(14_000)
		})
		expect(readProbe(renderer).visible).toBe(false)

		// Recovers before the grace delay elapses — the banner must never have opened.
		state = reduceLiaison(state, {
			type: 'requestSucceeded',
			at: new Date('2026-08-18T10:00:14Z'),
		})
		updateProbe(renderer, state)
		expect(readProbe(renderer).visible).toBe(false)

		act(() => {
			jest.advanceTimersByTime(5_000)
		})
		expect(readProbe(renderer).visible).toBe(false)
	})

	it('opens once the loss has held continuously for the grace delay, and the displayed duration keeps counting from the real drop instant', () => {
		let state = initialLiaisonState()
		state = reduceLiaison(state, {
			type: 'transport',
			online: false,
			at: new Date('2026-08-18T10:00:00Z'),
		})
		const renderer = renderProbe(state)

		act(() => {
			jest.advanceTimersByTime(15_000)
		})
		expect(readProbe(renderer).visible).toBe(true)

		// The duration is `useLiaisonDurationMs`'s own concern, ticking independently
		// (10s beat) off `changedAt` — the banner opening must never reset it to "0 s".
		act(() => {
			jest.advanceTimersByTime(5_000) // 20s total elapsed since the real drop
		})
		expect(readProbe(renderer).downForMs).toBe(20_000)
	})

	it('closes immediately on recovery, without a symmetric delay', () => {
		let state = initialLiaisonState()
		state = reduceLiaison(state, {
			type: 'transport',
			online: false,
			at: new Date('2026-08-18T10:00:00Z'),
		})
		const renderer = renderProbe(state)
		act(() => {
			jest.advanceTimersByTime(15_000)
		})
		expect(readProbe(renderer).visible).toBe(true)

		state = reduceLiaison(state, {
			type: 'requestSucceeded',
			at: new Date('2026-08-18T10:00:15Z'),
		})
		updateProbe(renderer, state)
		expect(readProbe(renderer).visible).toBe(false)
	})

	it('starts a fresh grace delay on a second loss after a recovery', () => {
		let state = initialLiaisonState()
		state = reduceLiaison(state, {
			type: 'transport',
			online: false,
			at: new Date('2026-08-18T10:00:00Z'),
		})
		const renderer = renderProbe(state)
		act(() => {
			jest.advanceTimersByTime(15_000)
		})
		expect(readProbe(renderer).visible).toBe(true)

		state = reduceLiaison(state, {
			type: 'requestSucceeded',
			at: new Date('2026-08-18T10:00:15Z'),
		})
		updateProbe(renderer, state)
		expect(readProbe(renderer).visible).toBe(false)

		// A second loss, right after the recovery — must not reopen instantly just
		// because a grace delay already elapsed once.
		state = reduceLiaison(state, {
			type: 'transport',
			online: false,
			at: new Date('2026-08-18T10:00:15Z'),
		})
		updateProbe(renderer, state)
		expect(readProbe(renderer).visible).toBe(false)

		act(() => {
			jest.advanceTimersByTime(14_000)
		})
		expect(readProbe(renderer).visible).toBe(false)

		act(() => {
			jest.advanceTimersByTime(1_000)
		})
		expect(readProbe(renderer).visible).toBe(true)
	})

	// Point 4 — outside an Operation, `resolveLiaison` can project a `lost` status
	// whose `changedAt` is null (the transport never explicitly transitioned). The
	// grace delay must start from the moment the hook itself first observes `lost`,
	// not open the banner immediately.
	it('starts the grace delay from first observation when changedAt is null', () => {
		const state: LiaisonState = {
			status: 'lost',
			changedAt: null,
			consecutiveFailures: 0,
			transportOnline: false,
			transportChangedAt: null,
		}
		const renderer = renderProbe(state)
		expect(readProbe(renderer).visible).toBe(false)

		act(() => {
			jest.advanceTimersByTime(14_000)
		})
		expect(readProbe(renderer).visible).toBe(false)

		act(() => {
			jest.advanceTimersByTime(1_000)
		})
		expect(readProbe(renderer).visible).toBe(true)
	})

	it('stays hidden throughout while the Liaison is established', () => {
		const state = initialLiaisonState()
		const renderer = renderProbe(state)

		act(() => {
			jest.advanceTimersByTime(60_000)
		})
		expect(readProbe(renderer).visible).toBe(false)
	})
})

// /Sentry FIELD-2 — this is exactly the crash's own condition: a Liaison down
// (`online: false`) for hours while backgrounded, ticking every 10s with nothing ever
// draining the resulting Fabric mount-item queue until the resume that OOMs.
describe('useLiaisonDurationMs backgrounding', () => {
	it('freezes the duration while backgrounded, and resumes counting on return', () => {
		let state = initialLiaisonState()
		state = reduceLiaison(state, {
			type: 'transport',
			online: false,
			at: new Date('2026-08-18T10:00:00Z'),
		})
		const renderer = renderProbe(state)
		act(() => {
			jest.advanceTimersByTime(20_000)
		})
		expect(readProbe(renderer).downForMs).toBe(20_000)

		mockAppActive = false
		updateProbe(renderer, state)
		act(() => {
			// 4h34, the real FIELD-2 session length — the beat must not resume this
			// duration on its own while backgrounded.
			jest.advanceTimersByTime(4 * 60 * 60 * 1000 + 34 * 60 * 1000)
		})
		expect(readProbe(renderer).downForMs).toBe(20_000)

		mockAppActive = true
		updateProbe(renderer, state)
		// The very first tick back is immediate (`useIntervalWhenActive`'s own
		// guarantee), not up to a further 10s beat away.
		expect(readProbe(renderer).downForMs).toBeGreaterThan(20_000)
	})
})

// RootNavigator (App.tsx) now owns this hook above MainTabs, so it can
// run while not inside an Operation (Login/OperationPicker) too. `active` keeps its
// ticking interval scoped to exactly the same window as before (the guard-rail: no
// unconditioned timer moves higher in the tree than it already ran).
describe('useLiaisonDurationMs active gating', () => {
	it('does not tick while inactive, even with a changedAt to count from', () => {
		let state = initialLiaisonState()
		state = reduceLiaison(state, {
			type: 'transport',
			online: false,
			at: new Date('2026-08-18T10:00:00Z'),
		})
		const renderer = renderProbe(state, false)
		expect(readProbe(renderer).downForMs).toBe(0)

		act(() => {
			jest.advanceTimersByTime(30_000)
		})
		// Still the value computed at the moment of the render, not re-ticked — no
		// interval was ever armed.
		expect(readProbe(renderer).downForMs).toBe(0)
	})

	it('starts ticking as soon as active flips true, from the real drop instant', () => {
		let state = initialLiaisonState()
		state = reduceLiaison(state, {
			type: 'transport',
			online: false,
			at: new Date('2026-08-18T10:00:00Z'),
		})
		const renderer = renderProbe(state, false)

		act(() => {
			jest.advanceTimersByTime(10_000)
		})
		expect(readProbe(renderer).downForMs).toBe(0)

		updateProbe(renderer, state, true)
		// Re-reads the clock on activation itself, same as on a fresh transition.
		expect(readProbe(renderer).downForMs).toBe(10_000)

		act(() => {
			jest.advanceTimersByTime(10_000)
		})
		expect(readProbe(renderer).downForMs).toBe(20_000)
	})
})
