// One in-app « Arrivé à … » per arrival. The arrival reaches this phone
// through three doors: its own proximity detection, « Je suis arrivé », and the realtime
// `poiAssignment.arrived` event (the server's detection, or a crewmate's). Each door calls
// `signalArrival`; the map listens once, keyed on the POI Assignment id, so the message and
// the « Suivant » card follow the same course whichever door was first.
//
// Module-level like `poi-arrival.ts`'s dedup: the three doors live in different hooks.
export interface ArrivalSignal {
	poiAssignmentId: string
	poiName: string
}

type Listener = (arrival: ArrivalSignal) => void

const seen = new Set<string>()
const listeners = new Set<Listener>()

export function signalArrival(arrival: ArrivalSignal): void {
	if (seen.has(arrival.poiAssignmentId)) return
	seen.add(arrival.poiAssignmentId)
	for (const listener of listeners) listener(arrival)
}

// Whether this phone has seen the arrival of that POI Assignment, by any door.
export function wasArrivalSignalled(poiAssignmentId: string): boolean {
	return seen.has(poiAssignmentId)
}

export function subscribeArrivals(listener: Listener): () => void {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

export function resetArrivalSignalsForTests(): void {
	seen.clear()
	listeners.clear()
}
