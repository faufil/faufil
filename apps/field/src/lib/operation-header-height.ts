import { useSyncExternalStore } from 'react'
import type { LayoutChangeEvent } from 'react-native'

// The Operation header's height, as last laid out, so the app's message for a
// notification can sit just under it without MainTabs threading a measure through.
let height = 0
const listeners = new Set<() => void>()

export function reportOperationHeaderHeight(event: LayoutChangeEvent) {
	const next = event.nativeEvent.layout.height
	if (next === height) return
	height = next
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

export function useOperationHeaderHeight(): number {
	return useSyncExternalStore(subscribe, () => height)
}
