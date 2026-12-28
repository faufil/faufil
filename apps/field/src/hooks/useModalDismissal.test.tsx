import { createElement, useState } from 'react'
import { Platform } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { MODAL_DISMISS_FALLBACK_MS, useModalDismissal } from './useModalDismissal'

function renderProbe(onDismissed: () => void) {
	let setVisible!: (visible: boolean) => void
	let latest!: ReturnType<typeof useModalDismissal>
	function Probe() {
		const [visible, setVisibleState] = useState(true)
		setVisible = setVisibleState
		latest = useModalDismissal(visible, onDismissed)
		return null
	}
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(createElement(Probe))
	})
	// What BottomSheet does: hide, then report the sheet closed at the end of its animation.
	const close = () => {
		act(() => setVisible(false))
		act(() => latest.onClosed())
	}
	return {
		renderer,
		close,
		reopen: () => act(() => setVisible(true)),
		modalDismissed: () => act(() => latest.onModalDismiss()),
		waiting: () => latest.waiting,
	}
}

// On iPhone, « Choisir une photo » closed the menu and the photo library never
// opened: `onDismissed` ran while the sheet's `Modal` was still being dismissed, and iOS
// refuses to present a picker over it.
describe('useModalDismissal', () => {
	const originalOS = Platform.OS
	beforeEach(() => {
		jest.useFakeTimers()
	})
	afterEach(() => {
		Platform.OS = originalOS
		jest.useRealTimers()
	})

	it('on iOS, calls onDismissed only once the Modal reports its dismissal', () => {
		Platform.OS = 'ios'
		const onDismissed = jest.fn()
		const probe = renderProbe(onDismissed)

		probe.close()
		expect(probe.waiting()).toBe(true)
		expect(onDismissed).not.toHaveBeenCalled()

		probe.modalDismissed()
		expect(probe.waiting()).toBe(false)
		expect(onDismissed).toHaveBeenCalledTimes(1)

		act(() => jest.advanceTimersByTime(MODAL_DISMISS_FALLBACK_MS * 2))
		probe.modalDismissed()
		expect(onDismissed).toHaveBeenCalledTimes(1)
	})

	it('on iOS, still calls onDismissed once if the Modal never reports its dismissal', () => {
		Platform.OS = 'ios'
		const onDismissed = jest.fn()
		const probe = renderProbe(onDismissed)

		probe.close()
		act(() => jest.advanceTimersByTime(MODAL_DISMISS_FALLBACK_MS - 1))
		expect(onDismissed).not.toHaveBeenCalled()

		act(() => jest.advanceTimersByTime(1))
		expect(probe.waiting()).toBe(false)
		expect(onDismissed).toHaveBeenCalledTimes(1)

		probe.modalDismissed()
		expect(onDismissed).toHaveBeenCalledTimes(1)
	})

	it('on iOS, reopening before the Modal is gone cancels onDismissed', () => {
		Platform.OS = 'ios'
		const onDismissed = jest.fn()
		const probe = renderProbe(onDismissed)

		probe.close()
		probe.reopen()
		probe.modalDismissed()
		act(() => jest.advanceTimersByTime(MODAL_DISMISS_FALLBACK_MS * 2))

		expect(probe.waiting()).toBe(false)
		expect(onDismissed).not.toHaveBeenCalled()
	})

	it('on Android, calls onDismissed as soon as the sheet is closed, as before', () => {
		Platform.OS = 'android'
		const onDismissed = jest.fn()
		const probe = renderProbe(onDismissed)

		probe.close()
		expect(probe.waiting()).toBe(false)
		expect(onDismissed).toHaveBeenCalledTimes(1)
	})
})
