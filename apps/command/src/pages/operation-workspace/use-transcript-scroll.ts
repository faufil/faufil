import { useLayoutEffect, useRef, useState } from 'react'

// Within this many pixels of the bottom counts as "at the bottom" (some browsers
// report a few sub-pixels off).
const NEAR_BOTTOM_THRESHOLD_PX = 80

export function scrollToMessage(container: HTMLElement | null, messageId: string) {
	const element = container?.querySelector(`[data-message-id="${messageId}"]`)
	element?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
}

export interface TranscriptScrollEntry {
	id: string
	// Written by someone else and already on the server: what "N nouveaux" counts.
	isIncoming: boolean
}

// Opening a thread jumps to its latest message; on the same thread,
// an arrival only pulls the view down if the operator was already at the bottom.
// Otherwise incoming messages are counted, from the first one, for "N nouveaux".
export function useTranscriptScroll(
	targetKey: string,
	entries: ReadonlyArray<TranscriptScrollEntry>,
) {
	const scrollRef = useRef<HTMLDivElement>(null)
	const [isNearBottom, setIsNearBottom] = useState(true)
	const [firstNewId, setFirstNewId] = useState<string | null>(null)
	const prevTargetKeyRef = useRef<string | null>(null)
	const prevCountRef = useRef(0)
	const total = entries.length

	// biome-ignore lint/correctness/useExhaustiveDependencies: `entries` is only read when `total` changes
	useLayoutEffect(() => {
		const el = scrollRef.current
		const switchedThread = prevTargetKeyRef.current !== targetKey
		const grew = total > prevCountRef.current
		if (el && (switchedThread || (grew && isNearBottom))) {
			el.scrollTop = el.scrollHeight
			if (switchedThread) {
				setIsNearBottom(true)
				setFirstNewId(null)
			}
		} else if (grew && !isNearBottom && firstNewId === null) {
			const incoming = entries.slice(prevCountRef.current).find((entry) => entry.isIncoming)
			if (incoming) setFirstNewId(incoming.id)
		}
		prevTargetKeyRef.current = targetKey
		prevCountRef.current = total
	}, [targetKey, total, isNearBottom, firstNewId])

	function handleScroll() {
		const el = scrollRef.current
		if (!el) return
		const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_THRESHOLD_PX
		setIsNearBottom(nearBottom)
		if (nearBottom) setFirstNewId(null)
	}

	function scrollToLatest() {
		const el = scrollRef.current
		if (!el) return
		el.scrollTop = el.scrollHeight
		setIsNearBottom(true)
		setFirstNewId(null)
	}

	const firstNewIndex = firstNewId ? entries.findIndex((entry) => entry.id === firstNewId) : -1
	const newCount =
		firstNewIndex >= 0 ? entries.slice(firstNewIndex).filter((entry) => entry.isIncoming).length : 0

	function scrollToFirstNew() {
		if (firstNewId) scrollToMessage(scrollRef.current, firstNewId)
		setFirstNewId(null)
	}

	return { scrollRef, isNearBottom, newCount, handleScroll, scrollToLatest, scrollToFirstNew }
}
