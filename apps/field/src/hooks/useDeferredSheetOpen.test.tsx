import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { useDeferredSheetOpen } from './useDeferredSheetOpen'

function renderProbe(onClose: () => void) {
	let api!: ReturnType<typeof useDeferredSheetOpen>

	function Probe() {
		api = useDeferredSheetOpen(onClose)
		return null
	}

	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(createElement(Probe))
	})
	return { renderer, api: () => api }
}

// The mechanic AccountAndDataSheet relies on: a caller chaining "close, then open
// another sheet" must call `onClose` right away but only fire the deferred opener once
// `handleDismissed` is invoked, never before — precisely so the two sheets' underlying
// `Modal`s never coexist.
describe('useDeferredSheetOpen', () => {
	it('calls onClose immediately but defers the opener until handleDismissed fires', () => {
		const onClose = jest.fn()
		const open = jest.fn()
		const { api } = renderProbe(onClose)

		act(() => {
			api().closeThenOpen(open)
		})
		expect(onClose).toHaveBeenCalledTimes(1)
		expect(open).not.toHaveBeenCalled()

		act(() => {
			api().handleDismissed()
		})
		expect(open).toHaveBeenCalledTimes(1)
	})

	it('does nothing on handleDismissed when no open is pending', () => {
		const { api } = renderProbe(jest.fn())
		expect(() => api().handleDismissed()).not.toThrow()
	})

	it('only fires the most recently deferred opener, never a stale one', () => {
		const onClose = jest.fn()
		const first = jest.fn()
		const second = jest.fn()
		const { api } = renderProbe(onClose)

		act(() => {
			api().closeThenOpen(first)
			api().closeThenOpen(second)
			api().handleDismissed()
		})

		expect(first).not.toHaveBeenCalled()
		expect(second).toHaveBeenCalledTimes(1)
	})
})
