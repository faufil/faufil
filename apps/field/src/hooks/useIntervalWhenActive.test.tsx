import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

// Same mocking seam as usePoiAcknowledgeOnView.test.tsx — the hook under test reads
// foreground state exclusively through `useAppStateActive`, so tests drive it by
// flipping this mock rather than reaching for `AppState` itself.
let mockAppActive = true
jest.mock('./useAppStateActive', () => ({
	useAppStateActive: () => mockAppActive,
}))

import { useIntervalWhenActive, useTimeoutWhenActive } from './useIntervalWhenActive'

function renderIntervalProbe(callback: () => void, intervalMs: number | false) {
	function Probe() {
		useIntervalWhenActive(callback, intervalMs)
		return null
	}
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(createElement(Probe))
	})
	return renderer
}

function renderTimeoutProbe(callback: () => void, computeDelayMs: () => number | false) {
	function Probe() {
		useTimeoutWhenActive(callback, computeDelayMs)
		return null
	}
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(createElement(Probe))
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

describe('useIntervalWhenActive', () => {
	it('ticks on the given cadence while the app is active', () => {
		const callback = jest.fn()
		renderIntervalProbe(callback, 1000)
		callback.mockClear() // drop the immediate on-mount tick

		act(() => {
			jest.advanceTimersByTime(3000)
		})

		expect(callback).toHaveBeenCalledTimes(3)
	})

	it('fires immediately on mount while active, rather than waiting for the first beat', () => {
		const callback = jest.fn()
		renderIntervalProbe(callback, 10_000)

		expect(callback).toHaveBeenCalledTimes(1)
	})

	it('never ticks while backgrounded', () => {
		mockAppActive = false
		const callback = jest.fn()
		renderIntervalProbe(callback, 1000)

		act(() => {
			jest.advanceTimersByTime(10_000)
		})

		expect(callback).not.toHaveBeenCalled()
	})

	it('fires immediately on returning to the foreground, not at the next beat', () => {
		mockAppActive = false
		const callback = jest.fn()

		function Probe({ active }: { active: boolean }) {
			mockAppActive = active
			useIntervalWhenActive(callback, 10_000)
			return null
		}
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(createElement(Probe, { active: false }))
		})
		expect(callback).not.toHaveBeenCalled()

		act(() => {
			mockAppActive = true
			renderer.update(createElement(Probe, { active: true }))
		})

		expect(callback).toHaveBeenCalledTimes(1)
	})

	it('stops ticking once backgrounded again', () => {
		const callback = jest.fn()
		function Probe({ active }: { active: boolean }) {
			mockAppActive = active
			useIntervalWhenActive(callback, 1000)
			return null
		}
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(createElement(Probe, { active: true }))
		})
		callback.mockClear()

		act(() => {
			mockAppActive = false
			renderer.update(createElement(Probe, { active: false }))
		})
		act(() => {
			jest.advanceTimersByTime(10_000)
		})

		expect(callback).not.toHaveBeenCalled()
	})

	it('never ticks and never fires immediately when intervalMs is false', () => {
		const callback = jest.fn()
		renderIntervalProbe(callback, false)

		act(() => {
			jest.advanceTimersByTime(60_000)
		})

		expect(callback).not.toHaveBeenCalled()
	})

	it('starts ticking once intervalMs flips from false to a real cadence', () => {
		const callback = jest.fn()
		function Probe({ intervalMs }: { intervalMs: number | false }) {
			useIntervalWhenActive(callback, intervalMs)
			return null
		}
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(createElement(Probe, { intervalMs: false }))
		})
		expect(callback).not.toHaveBeenCalled()

		act(() => {
			renderer.update(createElement(Probe, { intervalMs: 1000 }))
		})
		expect(callback).toHaveBeenCalledTimes(1)
	})

	it('stops on unmount', () => {
		const callback = jest.fn()
		const renderer = renderIntervalProbe(callback, 1000)
		callback.mockClear()

		act(() => {
			renderer.unmount()
		})
		act(() => {
			jest.advanceTimersByTime(10_000)
		})

		expect(callback).not.toHaveBeenCalled()
	})
})

describe('useTimeoutWhenActive', () => {
	it('reschedules using a freshly computed delay before every tick', () => {
		// Mirrors the age label's own shape: the delay is a function of how many ticks have
		// already fired (there, of elapsed time), read again on every reschedule
		// rather than captured once at mount — the 1s → 10s escalation this hook
		// exists to support.
		let tickCount = 0
		const callback = jest.fn(() => {
			tickCount++
		})
		const computeDelayMs = jest.fn(() => (tickCount === 0 ? 1000 : 10_000))
		renderTimeoutProbe(callback, computeDelayMs)

		act(() => {
			jest.advanceTimersByTime(1000)
		})
		expect(callback).toHaveBeenCalledTimes(1)

		act(() => {
			jest.advanceTimersByTime(9999)
		})
		expect(callback).toHaveBeenCalledTimes(1)
		act(() => {
			jest.advanceTimersByTime(1)
		})
		expect(callback).toHaveBeenCalledTimes(2)
	})

	it('does not fire immediately on mount', () => {
		const callback = jest.fn()
		renderTimeoutProbe(callback, () => 1000)

		expect(callback).not.toHaveBeenCalled()
	})

	it('never ticks while backgrounded', () => {
		mockAppActive = false
		const callback = jest.fn()
		renderTimeoutProbe(callback, () => 1000)

		act(() => {
			jest.advanceTimersByTime(10_000)
		})

		expect(callback).not.toHaveBeenCalled()
	})

	it('never ticks and never schedules while computeDelayMs returns false', () => {
		const callback = jest.fn()
		renderTimeoutProbe(callback, () => false)

		act(() => {
			jest.advanceTimersByTime(60_000)
		})

		expect(callback).not.toHaveBeenCalled()
	})

	it('starts ticking once computeDelayMs flips from false to a real delay, without waiting for an AppState change', () => {
		const callback = jest.fn()
		function Probe({ enabled }: { enabled: boolean }) {
			useTimeoutWhenActive(callback, () => (enabled ? 1000 : false))
			return null
		}
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(createElement(Probe, { enabled: false }))
		})

		act(() => {
			jest.advanceTimersByTime(10_000)
		})
		expect(callback).not.toHaveBeenCalled()

		act(() => {
			renderer.update(createElement(Probe, { enabled: true }))
		})
		act(() => {
			jest.advanceTimersByTime(1000)
		})
		expect(callback).toHaveBeenCalledTimes(1)
	})

	it('resumes ticking on returning to the foreground', () => {
		mockAppActive = false
		const callback = jest.fn()
		function Probe({ active }: { active: boolean }) {
			mockAppActive = active
			useTimeoutWhenActive(callback, () => 1000)
			return null
		}
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(createElement(Probe, { active: false }))
		})

		act(() => {
			mockAppActive = true
			renderer.update(createElement(Probe, { active: true }))
		})
		act(() => {
			jest.advanceTimersByTime(1000)
		})

		expect(callback).toHaveBeenCalledTimes(1)
	})
})
