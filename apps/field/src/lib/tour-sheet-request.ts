// Moi's « Ensuite : … » line opens the Map tab with its Tournée sheet. The sheet's
// state lives in the map (`useMapTour`), so the request crosses tabs through this module, like
// `arrival-signal.ts`. Kept pending until the map takes it, in case it is not listening yet.
type Listener = () => void

let pending = false
const listeners = new Set<Listener>()

export function requestTourSheet(): void {
	pending = true
	for (const listener of listeners) listener()
}

// True once per request.
export function takeTourSheetRequest(): boolean {
	const wasPending = pending
	pending = false
	return wasPending
}

export function subscribeTourSheetRequests(listener: Listener): () => void {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}
