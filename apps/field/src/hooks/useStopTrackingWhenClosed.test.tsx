import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { useStopTrackingWhenClosed } from './useStopTrackingWhenClosed'

const mockStop = jest.fn(async (_reason: string) => undefined)

jest.mock('../lib/stop-tracking', () => ({
	stopPositionTracking: (reason: string) => mockStop(reason),
}))

function Probe({ closed }: { closed: boolean }) {
	useStopTrackingWhenClosed(closed)
	return null
}

describe('useStopTrackingWhenClosed', () => {
	beforeEach(() => mockStop.mockClear())

	it('stops tracking only once the Operation is closed', () => {
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(createElement(Probe, { closed: false }))
		})
		expect(mockStop).not.toHaveBeenCalled()

		act(() => {
			renderer.update(createElement(Probe, { closed: true }))
		})
		expect(mockStop).toHaveBeenCalledTimes(1)
		expect(mockStop).toHaveBeenCalledWith('operation-closed')
	})
})
