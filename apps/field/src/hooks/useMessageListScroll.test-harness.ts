import { createElement } from 'react'
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { useMessageListScroll } from './useMessageListScroll'

type Api = ReturnType<typeof useMessageListScroll>

export function renderProbe() {
	const scrollToEnd = jest.fn()
	const listRef = { current: { scrollToEnd } }
	let api!: Api

	function Probe() {
		api = useMessageListScroll(listRef, 'team')
		return null
	}

	act(() => {
		TestRenderer.create(createElement(Probe))
	})
	scrollToEnd.mockClear()
	const probe = {
		scrollToEnd,
		api: () => api,
		layout: (height: number) =>
			act(() => {
				api.onLayout({ nativeEvent: { layout: { height } } } as LayoutChangeEvent)
			}),
		scroll: (offset: number, viewport: number, content = 1000) =>
			act(() => {
				api.onScroll({
					nativeEvent: {
						contentOffset: { y: offset },
						contentSize: { height: content },
						layoutMeasurement: { height: viewport },
					},
				} as NativeSyntheticEvent<NativeScrollEvent>)
			}),
		// The reader's own drag, as opposed to a scroll this hook makes.
		drag: (offset: number, viewport: number, content = 1000) => {
			act(() => {
				api.onScrollBeginDrag()
			})
			probe.scroll(offset, viewport, content)
		},
		content: (height: number) =>
			act(() => {
				api.onContentSizeChange(400, height)
			}),
	}
	return probe
}
