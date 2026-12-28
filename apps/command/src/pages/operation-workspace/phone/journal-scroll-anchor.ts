import { type RefObject, useCallback, useLayoutEffect, useRef } from 'react'

// A new entry must not move what the person is reading. Safari on iPhone has no CSS
// scroll anchoring, so the list keeps its own: the first entry visible at the top, and how far
// it sits from the top. Each row carries `data-entry-id`.

export type ScrollAnchor = { id: string; offset: number }

/** Row edges and `viewTop` are screen coordinates. No anchor at the very top: a new entry shows. */
export function pickScrollAnchor(
	rows: readonly { id: string; top: number; bottom: number }[],
	scrollTop: number,
	viewTop: number,
): ScrollAnchor | null {
	if (scrollTop <= 0) return null
	const row = rows.find((candidate) => candidate.bottom > viewTop)
	return row ? { id: row.id, offset: row.top - viewTop } : null
}

/** Where to scroll so the anchor is back at the offset it had. */
export function restoredScrollTop(scrollTop: number, anchor: ScrollAnchor, offsetNow: number) {
	return scrollTop + (offsetNow - anchor.offset)
}

function rowsOf(list: HTMLElement) {
	const viewTop = list.getBoundingClientRect().top
	const rows = [...list.querySelectorAll<HTMLElement>('[data-entry-id]')].map((element) => {
		const box = element.getBoundingClientRect()
		return { id: element.dataset.entryId ?? '', top: box.top, bottom: box.bottom }
	})
	return { rows, viewTop }
}

/** Keeps the anchor in place when `entries` changes. Returns the list's `onScroll`. */
export function useJournalScrollAnchor(listRef: RefObject<HTMLElement | null>, entries: unknown) {
	const anchorRef = useRef<ScrollAnchor | null>(null)

	const onScroll = useCallback(() => {
		const list = listRef.current
		if (!list) return
		const { rows, viewTop } = rowsOf(list)
		anchorRef.current = pickScrollAnchor(rows, list.scrollTop, viewTop)
	}, [listRef])

	// biome-ignore lint/correctness/useExhaustiveDependencies: runs on each new list of entries
	useLayoutEffect(() => {
		const list = listRef.current
		const anchor = anchorRef.current
		if (!list || !anchor) return
		const { rows, viewTop } = rowsOf(list)
		const row = rows.find((candidate) => candidate.id === anchor.id)
		if (row) list.scrollTop = restoredScrollTop(list.scrollTop, anchor, row.top - viewTop)
		onScroll()
	}, [entries, listRef, onScroll])

	return onScroll
}
