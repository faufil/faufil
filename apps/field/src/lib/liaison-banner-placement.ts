import { useSyncExternalStore } from 'react'

// On the Map tab, « Liaison perdue » joins the single status banner above the tab
// bar: at the top of the screen it would cover the SOS. RootNavigator still draws
// the strip everywhere else, so MainTabs tells it, through this, when the map has it.

let shownOnMap = false
const listeners = new Set<() => void>()

export function setLiaisonShownOnMap(value: boolean): void {
	if (shownOnMap === value) return
	shownOnMap = value
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

export function useLiaisonShownOnMap(): boolean {
	return useSyncExternalStore(subscribe, () => shownOnMap)
}
