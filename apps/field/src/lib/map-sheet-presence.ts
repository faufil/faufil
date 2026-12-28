import { useSyncExternalStore } from 'react'

// How many map sheets are open right now. A map sheet covers the tabs, so the bar
// under the map reads this to go inert (it stays laid out under the sheet). A module
// store rather than a prop: the sheets live deep inside MapScreen, the bar in MainTabs.
let openCount = 0
const listeners = new Set<() => void>()

function emit() {
	for (const listener of listeners) listener()
}

// Returns the matching release, to call once the sheet is closed.
export function registerOpenMapSheet(): () => void {
	openCount += 1
	emit()
	let released = false
	return () => {
		if (released) return
		released = true
		openCount -= 1
		emit()
	}
}

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

const snapshot = () => openCount > 0

export function useMapSheetOpen(): boolean {
	return useSyncExternalStore(subscribe, snapshot, snapshot)
}
