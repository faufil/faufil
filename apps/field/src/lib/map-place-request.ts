import { useSyncExternalStore } from 'react'

import type { MapPlaceRequest } from './message-place'

// A place touched in Messages, for the Map tab to show. A store rather than a
// MainTabs prop: Messages writes it and switches tab, the Map reads it and clears it on blur.
let current: MapPlaceRequest | null = null
const listeners = new Set<() => void>()

export function setMapPlaceRequest(request: MapPlaceRequest | null) {
	current = request
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

export function useMapPlaceRequest(): MapPlaceRequest | null {
	return useSyncExternalStore(subscribe, () => current)
}
