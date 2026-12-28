import { act } from 'react-test-renderer'

import { renderProbe } from './useMessageListScroll.test-harness'

// The items are bubble groups: one's own message joins the last group without
// adding an item, then a photo grows once loaded. The content height is what changes.
describe('useMessageListScroll — after sending', () => {
	it('shows the sent message even from scrollback, then follows its photo growing', () => {
		const probe = renderProbe()
		probe.layout(600)
		probe.content(1000)
		probe.drag(100, 600)
		// The composer accepted the message.
		act(() => {
			probe.api().scrollToLatest()
		})
		expect(probe.api().isAtBottom).toBe(true)
		probe.scrollToEnd.mockClear()
		probe.content(1080) // the bubble
		probe.content(1300) // its photo, loaded
		expect(probe.scrollToEnd).toHaveBeenCalledTimes(2)
	})

	it('is not taken off the bottom by the events of its own animated scroll', () => {
		const probe = renderProbe()
		probe.layout(600)
		probe.content(1000)
		probe.drag(100, 600)
		act(() => {
			probe.api().scrollToLatest()
		})
		probe.scroll(250, 600) // halfway through the animation, 150 px from the bottom
		expect(probe.api().isAtBottom).toBe(true)
		probe.scrollToEnd.mockClear()
		probe.content(1200)
		expect(probe.scrollToEnd).toHaveBeenCalledWith({ animated: true })
	})

	it('does not follow a shrink, only growth', () => {
		const probe = renderProbe()
		probe.content(1000)
		probe.content(900)
		expect(probe.scrollToEnd).not.toHaveBeenCalled()
	})

	it('counts a scroll up it did not make as reading history (screen reader, status bar)', () => {
		const probe = renderProbe()
		probe.layout(600)
		probe.content(1000)
		probe.scroll(400, 600)
		probe.scroll(0, 600) // status-bar tap: back to the top, no drag
		probe.content(1080)
		expect(probe.scrollToEnd).not.toHaveBeenCalled()
		expect(probe.api().isAtBottom).toBe(false)
	})
})
