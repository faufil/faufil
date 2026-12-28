import { renderProbe } from './useMessageListScroll.test-harness'

// Opening the keyboard (or growing the composer) shrinks the list; the FlatList
// keeps its offset from the top, so without a re-pin the last message slides under the
// composer.
describe('useMessageListScroll — the list shrinks under the keyboard', () => {
	it('keeps the last message visible when the reader was at the bottom', () => {
		const probe = renderProbe()
		probe.layout(600)
		probe.scroll(400, 600) // 1000 - 400 - 600 = 0: at the bottom
		probe.layout(300) // keyboard open
		expect(probe.scrollToEnd).toHaveBeenCalledWith({ animated: false })
		expect(probe.api().isAtBottom).toBe(true)
	})

	it('re-pins even when the resize scroll event arrives before the new layout', () => {
		const probe = renderProbe()
		probe.layout(600)
		probe.scroll(400, 600)
		// The resize's own scroll event: same offset, smaller viewport, 300 px "from the
		// bottom". It is not the reader scrolling away.
		probe.scroll(400, 300)
		expect(probe.api().isAtBottom).toBe(true)
		probe.layout(300)
		expect(probe.scrollToEnd).toHaveBeenCalledWith({ animated: false })
	})

	it('leaves the position alone when the reader was reading older messages', () => {
		const probe = renderProbe()
		probe.layout(600)
		probe.drag(100, 600) // 300 px from the bottom
		probe.layout(300)
		expect(probe.scrollToEnd).not.toHaveBeenCalled()
		expect(probe.api().isAtBottom).toBe(false)
	})

	it('re-pins when the composer grows (a citation) as well as when it shrinks back', () => {
		const probe = renderProbe()
		probe.layout(600)
		probe.scroll(400, 600)
		probe.layout(540) // citation shown above the composer
		probe.layout(600) // citation removed
		expect(probe.scrollToEnd).toHaveBeenCalledTimes(2)
	})

	it('does not scroll on the first layout, only on a change', () => {
		const probe = renderProbe()
		probe.layout(600)
		probe.layout(600)
		expect(probe.scrollToEnd).not.toHaveBeenCalled()
	})
})

describe('useMessageListScroll — new messages (earlier behaviour, kept)', () => {
	it('does not move a reader reading scrollback when a message arrives', () => {
		const probe = renderProbe()
		probe.layout(600)
		probe.content(1000)
		probe.drag(100, 600)
		probe.content(1080)
		expect(probe.scrollToEnd).not.toHaveBeenCalled()
		expect(probe.api().isAtBottom).toBe(false)
	})

	it('follows a new message when the reader is at the bottom', () => {
		const probe = renderProbe()
		probe.layout(600)
		probe.content(1000)
		probe.scroll(400, 600)
		probe.content(1080)
		expect(probe.scrollToEnd).toHaveBeenCalledWith({ animated: true })
	})
})
