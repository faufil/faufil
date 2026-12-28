import { type RefObject, useEffect, useRef, useState } from 'react'
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native'

import { type ScrollableList, scrollListToEnd } from '../lib/scroll-list-to-end'
import { useRepinOnKeyboard } from './useRepinOnKeyboard'

// Close enough to the bottom that "the reader is following the fil live" still holds —
// the FlatList's own momentum can leave a few px of slack even at rest.
const NEAR_BOTTOM_THRESHOLD_PX = 40

// The Messages fil's scroll behaviour: opening a channel always jumps to its latest
// message; a new message only pulls the reader down if they were already at the bottom —
// reading scrollback must not get yanked (see "Dernier message" in MessagesScreen).
//
// The list also shrinks whenever the keyboard opens or the composer grows (a
// citation, a notice): the FlatList keeps its offset from the top, so the last message
// slides under the composer. `onLayout` re-pins the reader who was at the bottom; one
// reading scrollback keeps their offset, so what they were reading stays in place.
//
// New content is followed from `onContentSizeChange`, not from the item count: the
// items are bubble *groups*, so a message joining the last group (one's own, right after
// sending) added no item and was never followed, and a photo grows once its image has
// loaded. Only the reader's own drag says they left the bottom: the events of an animated
// `scrollToEnd` are not halfway "reading history".
export function useMessageListScroll(
	listRef: RefObject<ScrollableList | null>,
	channelKey: string,
) {
	const [isAtBottom, setIsAtBottomState] = useState(true)
	const isAtBottomRef = useRef(true)
	// The list's own height as last laid out; `null` until the first layout.
	const viewportHeightRef = useRef<number | null>(null)
	// The content's height as last reported; `null` until the first report.
	const contentHeightRef = useRef<number | null>(null)
	// Set by the reader's drag (or any scroll up: this hook only ever scrolls down, so a
	// screen reader or a status-bar tap counts too), cleared by every scroll it makes itself.
	const readerScrollingRef = useRef(false)
	const offsetRef = useRef(0)

	function setIsAtBottom(value: boolean) {
		isAtBottomRef.current = value
		setIsAtBottomState(value)
	}

	function scrollToEnd(animated: boolean) {
		readerScrollingRef.current = false
		scrollListToEnd(listRef.current, animated)
	}

	// biome-ignore lint/correctness/useExhaustiveDependencies: only the channel switch itself should jump, not every render.
	useEffect(() => {
		contentHeightRef.current = null
		scrollToEnd(false)
		setIsAtBottom(true)
	}, [channelKey])
	useRepinOnKeyboard(isAtBottomRef, () => scrollToEnd(true))

	function onScrollBeginDrag() {
		readerScrollingRef.current = true
	}

	function onContentSizeChange(_width: number, height: number) {
		const previousHeight = contentHeightRef.current
		contentHeightRef.current = height
		if (previousHeight !== null && height > previousHeight && isAtBottomRef.current) {
			scrollToEnd(true)
		}
	}

	function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
		const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent
		// A scroll event reporting a viewport other than the last laid-out one comes from
		// the resize itself (the keyboard opening, the composer growing), not from the
		// reader: it must not decide whether they were following the fil — `onLayout`
		// below needs the answer from before the resize.
		const viewportHeight = viewportHeightRef.current
		if (viewportHeight !== null && layoutMeasurement.height !== viewportHeight) return
		if (contentOffset.y < offsetRef.current) readerScrollingRef.current = true
		offsetRef.current = contentOffset.y
		const distanceFromBottom = contentSize.height - contentOffset.y - layoutMeasurement.height
		if (distanceFromBottom < NEAR_BOTTOM_THRESHOLD_PX) setIsAtBottom(true)
		else if (readerScrollingRef.current) setIsAtBottom(false)
	}

	function onLayout(event: LayoutChangeEvent) {
		const { height } = event.nativeEvent.layout
		const previousHeight = viewportHeightRef.current
		viewportHeightRef.current = height
		if (previousHeight !== null && height !== previousHeight && isAtBottomRef.current) {
			scrollToEnd(false)
		}
	}

	// « Dernier message », and every send: one's own message is always shown, even
	// from scrollback, and the growth that follows (the bubble, then its photo) is followed.
	function scrollToLatest() {
		scrollToEnd(true)
		setIsAtBottom(true)
	}

	return { isAtBottom, onScroll, onScrollBeginDrag, onContentSizeChange, onLayout, scrollToLatest }
}
