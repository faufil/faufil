import { createElement, useState } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { useFlightOnceUnfollowed } from './useFlightOnceUnfollowed'

// On iPhone the Camera's `flyTo` reaches the native side at once, while the commit
// that drops the follow framing is mounted at the end of the JS task. Flying from that same
// task started the flight before the new Camera props, which then stopped it.
const flyTo = jest.fn()
let fly!: (target: { lat: number; lon: number }) => void
let follow!: boolean

function Harness() {
	const [cameraFollowEnabled, setCameraFollowEnabled] = useState(true)
	follow = cameraFollowEnabled
	fly = useFlightOnceUnfollowed(
		{ current: { flyTo } as never },
		cameraFollowEnabled,
		setCameraFollowEnabled,
	)
	return null
}

beforeEach(() => {
	jest.useFakeTimers()
	flyTo.mockReset()
	act(() => {
		TestRenderer.create(createElement(Harness))
	})
})

afterEach(() => {
	jest.useRealTimers()
})

describe('useFlightOnceUnfollowed', () => {
	it('stops following and flies only from a later task than the commit', () => {
		act(() => fly({ lat: 45.76, lon: 4.85 }))
		expect(follow).toBe(false)
		expect(flyTo).not.toHaveBeenCalled()

		act(() => jest.runOnlyPendingTimers())
		expect(flyTo).toHaveBeenCalledTimes(1)
		expect(flyTo).toHaveBeenCalledWith({ center: [4.85, 45.76], zoom: 15 })

		act(() => jest.runOnlyPendingTimers())
		expect(flyTo).toHaveBeenCalledTimes(1)
	})

	it('flies only to the last of two results chosen in quick succession', () => {
		act(() => fly({ lat: 45.76, lon: 4.85 }))
		act(() => fly({ lat: 45.8, lon: 4.9 }))
		act(() => jest.runOnlyPendingTimers())
		expect(flyTo.mock.calls).toEqual([[{ center: [4.9, 45.8], zoom: 15 }]])
	})
})
