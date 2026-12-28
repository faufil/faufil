interface ScrollToEnd {
	scrollToEnd: (params?: { animated?: boolean }) => void
}

// A FlatList, whose `getNativeScrollRef` gives the scroll view it renders.
export interface ScrollableList extends ScrollToEnd {
	getNativeScrollRef?: () => unknown
}

function hasScrollToEnd(value: unknown): value is ScrollToEnd {
	return typeof (value as Partial<ScrollToEnd> | null)?.scrollToEnd === 'function'
}

// Through the scroll view itself when the list gives it: the FlatList computes the
// end from the viewport height it last measured, and on iPhone the keyboard padding is
// animated off the JS thread, so the message just sent stopped under the composer. The
// scroll view's own command reads the native sizes.
export function scrollListToEnd(list: ScrollableList | null, animated: boolean) {
	const scrollView = list?.getNativeScrollRef?.()
	const target = hasScrollToEnd(scrollView) ? scrollView : list
	target?.scrollToEnd({ animated })
}
