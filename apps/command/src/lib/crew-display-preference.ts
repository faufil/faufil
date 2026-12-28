import { useSyncExternalStore } from 'react'

// How the map shows a dispersed crew: the Forme (each person's place) or the
// Point (the centre alone). « Forme » by default, kept per device like the other map
// preferences. A small store, as for the Position estimée
// (position-estimate-preference.ts): the settings popover, the map layer and the marker
// label read the same value without threading it through the map.
const CREW_DISPLAY_KEY = 'faufil-map-dispersed-crew-display'

export type CrewDisplay = 'shape' | 'point'

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem'>

export function loadCrewDisplay(storage: ReadableStorage): CrewDisplay {
	return storage.getItem(CREW_DISPLAY_KEY) === 'point' ? 'point' : 'shape'
}

export function persistCrewDisplay(storage: WritableStorage, value: CrewDisplay): void {
	storage.setItem(CREW_DISPLAY_KEY, value)
}

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

export function setCrewDisplay(value: CrewDisplay): void {
	persistCrewDisplay(window.localStorage, value)
	for (const listener of listeners) listener()
}

export function useCrewDisplay(): CrewDisplay {
	return useSyncExternalStore(subscribe, () => loadCrewDisplay(window.localStorage))
}
