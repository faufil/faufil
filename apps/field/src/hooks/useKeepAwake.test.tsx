import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { useKeepAwake } from './useKeepAwake'

const mockKeepAwake = {
	activate: jest.fn(),
	deactivate: jest.fn(),
}

jest.mock('../lib/keep-awake', () => ({
	__esModule: true,
	default: {
		activate: (...args: unknown[]) => mockKeepAwake.activate(...args),
		deactivate: (...args: unknown[]) => mockKeepAwake.deactivate(...args),
	},
}))

function Probe({ enabled }: { enabled: boolean }) {
	useKeepAwake(enabled)
	return null
}

function renderProbe(enabled: boolean) {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(createElement(Probe, { enabled }))
	})
	return renderer
}

beforeEach(() => {
	jest.clearAllMocks()
})

describe('useKeepAwake', () => {
	it('does not hold the wake-lock while disabled', () => {
		renderProbe(false)

		expect(mockKeepAwake.activate).not.toHaveBeenCalled()
	})

	it('acquires the wake-lock once enabled', () => {
		renderProbe(true)

		expect(mockKeepAwake.activate).toHaveBeenCalledTimes(1)
		expect(mockKeepAwake.deactivate).not.toHaveBeenCalled()
	})

	it('releases the wake-lock once disabled again', () => {
		const renderer = renderProbe(true)

		act(() => {
			renderer.update(createElement(Probe, { enabled: false }))
		})

		expect(mockKeepAwake.deactivate).toHaveBeenCalledTimes(1)
	})

	it('releases the wake-lock on unmount', () => {
		const renderer = renderProbe(true)

		act(() => {
			renderer.unmount()
		})

		expect(mockKeepAwake.deactivate).toHaveBeenCalledTimes(1)
	})
})
