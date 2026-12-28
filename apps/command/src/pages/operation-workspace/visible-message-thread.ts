import { useEffect, useState, useSyncExternalStore } from 'react'

import type { ThreadTarget } from './messages-panel-helpers'

// The fil the Messages tab shows in this window (`null`: tab closed), for which
// the map opens no bubble. One per window, like the tab: a module store, not workspace state.
let visibleThread: ThreadTarget | null = null
const listeners = new Set<() => void>()

function publish(next: ThreadTarget | null) {
	visibleThread = next
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

const NO_THREAD = () => null
export function useVisibleMessageThread(): ThreadTarget | null {
	return useSyncExternalStore(subscribe, () => visibleThread, NO_THREAD)
}

// The fil the Messages tab shows, published while mounted. A phone reads it from the URL.
export function usePublishVisibleThread(selected: ThreadTarget | null) {
	useEffect(() => {
		publish(selected)
		return () => publish(null)
	}, [selected])
}
export function useSelectedThread() {
	const [selected, setSelected] = useState<ThreadTarget | null>(null)
	usePublishVisibleThread(selected)
	return [selected, setSelected] as const
}
