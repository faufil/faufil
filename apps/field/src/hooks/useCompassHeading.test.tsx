import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { useCompassHeading } from './useCompassHeading'

const mockCompassHeading = { start: jest.fn(), stop: jest.fn() }

jest.mock('../lib/compass-heading', () => ({
	__esModule: true,
	default: {
		start: (...args: unknown[]) => mockCompassHeading.start(...args),
		stop: (...args: unknown[]) => mockCompassHeading.stop(...args),
	},
}))

let hookResult: number | null

function Probe({ enabled }: { enabled: boolean }) {
	hookResult = useCompassHeading(enabled)
	return null
}

function renderProbe(enabled: boolean) {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(createElement(Probe, { enabled }))
	})
	const setEnabled = (next: boolean) =>
		act(() => renderer.update(createElement(Probe, { enabled: next })))
	return { renderer, setEnabled }
}

// Calls the callback the last `start()` received, as the native module would.
function emitReading(heading: number) {
	const calls = mockCompassHeading.start.mock.calls
	const onReading = calls[calls.length - 1][1] as (r: { heading: number; accuracy: number }) => void
	act(() => onReading({ heading, accuracy: 5 }))
}

beforeEach(() => {
	jest.clearAllMocks()
})

describe('useCompassHeading', () => {
	it('does not start the sensor while disabled', () => {
		renderProbe(false)

		expect(mockCompassHeading.start).not.toHaveBeenCalled()
		expect(hookResult).toBeNull()
	})

	it('starts the sensor once enabled and reflects its readings', () => {
		renderProbe(true)
		expect(mockCompassHeading.start).toHaveBeenCalledWith(expect.any(Number), expect.any(Function))

		emitReading(42)

		expect(hookResult).toBe(42)
	})

	// Disabled means "in the background": leaving the foreground moves nothing.
	it('stops the sensor once disabled again, keeping the last heading and dropping late readings', () => {
		const { setEnabled } = renderProbe(true)
		emitReading(42)

		setEnabled(false)
		emitReading(200)

		expect(mockCompassHeading.stop).toHaveBeenCalledTimes(1)
		expect(hookResult).toBe(42)
	})

	it('stops the sensor on unmount', () => {
		const { renderer } = renderProbe(true)

		act(() => renderer.unmount())

		expect(mockCompassHeading.stop).toHaveBeenCalledTimes(1)
	})
})
