import { createElement } from 'react'
import { Keyboard } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { useMessageListScroll } from './useMessageListScroll'
import { renderProbe } from './useMessageListScroll.test-harness'

// The FlatList's own `scrollToEnd` computes the offset from the viewport height it
// last measured. On iPhone the keyboard padding is animated off the JS thread, so that height
// can be the one from before the keyboard opened, and the message just sent stopped under the
// composer. The scroll view's own command reads the native sizes.
describe('useMessageListScroll — native scroll view', () => {
	it('scrolls the native scroll view, not the list, when the list exposes it', () => {
		const nativeScrollToEnd = jest.fn()
		const listScrollToEnd = jest.fn()
		const listRef = {
			current: {
				scrollToEnd: listScrollToEnd,
				getNativeScrollRef: () => ({ scrollToEnd: nativeScrollToEnd }),
			},
		}
		let api!: ReturnType<typeof useMessageListScroll>
		function Probe() {
			api = useMessageListScroll(listRef, 'team')
			return null
		}
		act(() => {
			TestRenderer.create(createElement(Probe))
		})
		nativeScrollToEnd.mockClear()
		act(() => {
			api.scrollToLatest()
		})
		expect(nativeScrollToEnd).toHaveBeenCalledWith({ animated: true })
		expect(listScrollToEnd).not.toHaveBeenCalled()
	})
})

describe('useMessageListScroll — keyboard', () => {
	function renderWithKeyboard() {
		const listeners = new Map<string, () => void>()
		const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((
			event: string,
			listener: () => void,
		) => {
			listeners.set(event, listener)
			return { remove: () => listeners.delete(event) }
		}) as unknown as typeof Keyboard.addListener)
		const probe = renderProbe()
		return { probe, listeners, restore: () => spy.mockRestore() }
	}

	it('pins the reader at the bottom once the keyboard has opened or closed', () => {
		const { probe, listeners, restore } = renderWithKeyboard()
		probe.layout(600)
		probe.content(1000)
		act(() => listeners.get('keyboardDidShow')?.())
		expect(probe.scrollToEnd).toHaveBeenLastCalledWith({ animated: true })
		probe.scrollToEnd.mockClear()
		act(() => listeners.get('keyboardDidHide')?.())
		expect(probe.scrollToEnd).toHaveBeenLastCalledWith({ animated: true })
		restore()
	})

	it('leaves a reader in the scrollback where they are', () => {
		const { probe, listeners, restore } = renderWithKeyboard()
		probe.layout(600)
		probe.content(1000)
		probe.drag(100, 600)
		act(() => listeners.get('keyboardDidShow')?.())
		expect(probe.scrollToEnd).not.toHaveBeenCalled()
		restore()
	})
})
