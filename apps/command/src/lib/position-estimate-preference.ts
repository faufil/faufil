import { useSyncExternalStore } from 'react'

// The Position estimée box of the map settings: off by default, kept per
// device like the other map preferences (map-preferences.ts). A small store rather than
// state in OperationMap, so the settings popover and the map layer read the same value
// without threading it through the map.
const SHOW_POSITION_ESTIMATE_KEY = 'faufil-map-show-position-estimate'

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem'>

export function loadShowPositionEstimate(storage: ReadableStorage): boolean {
	return storage.getItem(SHOW_POSITION_ESTIMATE_KEY) === 'true'
}

export function persistShowPositionEstimate(storage: WritableStorage, value: boolean): void {
	storage.setItem(SHOW_POSITION_ESTIMATE_KEY, String(value))
}

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

export function setShowPositionEstimate(value: boolean): void {
	persistShowPositionEstimate(window.localStorage, value)
	for (const listener of listeners) listener()
}

export function useShowPositionEstimate(): boolean {
	return useSyncExternalStore(subscribe, () => loadShowPositionEstimate(window.localStorage))
}
