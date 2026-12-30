import { useSyncExternalStore } from 'react'

// « Choisir sur la carte » from « Joindre un lieu »: Messages asks, the Map tab aims and
// answers, Messages takes the point. A store rather than a prop, like map-place-request:
// the two tabs are siblings, and the composer keeps its text while the Map is in front.
export type PointPick =
	| { status: 'idle' }
	| { status: 'picking' }
	| { status: 'picked'; point: { lat: number; lon: number } }

const IDLE: PointPick = { status: 'idle' }
let current: PointPick = IDLE
const listeners = new Set<() => void>()

function set(next: PointPick) {
	current = next
	for (const listener of listeners) listener()
}

export function startPointPick() {
	set({ status: 'picking' })
}

// « Annuler », Back, or leaving the Map: nothing is joined.
export function cancelPointPick() {
	if (current.status === 'picking') set(IDLE)
}

export function finishPointPick(point: { lat: number; lon: number }) {
	if (current.status === 'picking') set({ status: 'picked', point })
}

// The point chosen, once: the composer joins it and the pick is over.
export function takePickedPoint(): { lat: number; lon: number } | null {
	if (current.status !== 'picked') return null
	const { point } = current
	set(IDLE)
	return point
}

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

export function usePointPick(): PointPick {
	return useSyncExternalStore(subscribe, () => current)
}
