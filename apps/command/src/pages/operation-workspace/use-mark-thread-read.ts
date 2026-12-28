import { useEffect, useRef, useState } from 'react'

import { useDocumentVisible } from './use-document-visible'

interface MarkThreadReadOptions {
	threadKey: string | null
	unreadCount: number
	enabled: boolean
	markThreadRead: (onSettled: (succeeded: boolean) => void) => void
}

// The open thread goes read (one `markThreadRead`) only while the window is visible:
// a message received while it is hidden stays unread until the operator comes back. After a
// failure, it waits for the next change (count, thread, visibility) rather than retrying in a loop.
export function useMarkThreadRead(options: MarkThreadReadOptions) {
	const { threadKey, unreadCount, enabled, markThreadRead } = options
	const visible = useDocumentVisible()
	const inFlightRef = useRef(false)
	const [successCount, setSuccessCount] = useState(0)
	// biome-ignore lint/correctness/useExhaustiveDependencies: `markThreadRead` is rebuilt every render; `successCount` re-checks after a success
	useEffect(() => {
		if (!enabled || !visible || !threadKey || unreadCount <= 0 || inFlightRef.current) return
		inFlightRef.current = true
		markThreadRead((succeeded) => {
			inFlightRef.current = false
			if (succeeded) setSuccessCount((count) => count + 1)
		})
	}, [threadKey, unreadCount, enabled, visible, successCount])
}
