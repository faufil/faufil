import { createElement, useState } from 'react'
import { Animated } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { useAnimatedSheetVisibility } from './useAnimatedSheetVisibility'

function renderProbe(onDismissed?: () => void) {
	let setVisible!: (visible: boolean) => void
	let mountedRef!: { current: boolean }

	function Probe() {
		const [visible, setVisibleState] = useState(true)
		setVisible = setVisibleState
		const { mounted } = useAnimatedSheetVisibility(visible, onDismissed)
		mountedRef = { current: mounted }
		return null
	}

	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(createElement(Probe))
	})
	return {
		renderer,
		setVisible: (visible: boolean) => setVisible(visible),
		isMounted: () => mountedRef.current,
	}
}

// The mount/close mechanic extracted from BottomSheet. The exit animation's own
// `finished` callback is native-driver-delivered and can simply never arrive if the UI
// thread is wedged (two `Modal`s briefly presented at once — see
// useDeferredSheetOpen.test.tsx — is exactly that kind of wedge on a real device).
describe('useAnimatedSheetVisibility', () => {
	it('unmounts even when the exit animation never reports completion', async () => {
		const timingSpy = jest.spyOn(Animated, 'timing').mockReturnValue({
			start: () => {},
			stop: () => {},
			reset: () => {},
		} as unknown as Animated.CompositeAnimation)
		jest.useFakeTimers()

		const { setVisible, isMounted } = renderProbe()

		act(() => {
			setVisible(false)
		})
		// Still "mounted": the (mocked, never-completing) exit animation is in flight.
		expect(isMounted()).toBe(true)

		act(() => {
			jest.advanceTimersByTime(500)
		})
		expect(isMounted()).toBe(false)

		jest.useRealTimers()
		timingSpy.mockRestore()
	})

	// The mechanic useDeferredSheetOpen relies on: a caller chaining "close, then
	// open another sheet" must wait for this callback rather than firing off its own
	// `onClose`, precisely so the two sheets' underlying `Modal`s never coexist.
	it('calls onDismissed once the close animation actually completes, not before', async () => {
		jest.useFakeTimers()
		const onDismissed = jest.fn()
		const { setVisible } = renderProbe(onDismissed)

		act(() => {
			setVisible(false)
		})
		expect(onDismissed).not.toHaveBeenCalled()

		act(() => {
			jest.advanceTimersByTime(500)
		})
		expect(onDismissed).toHaveBeenCalledTimes(1)

		jest.useRealTimers()
	})
})
