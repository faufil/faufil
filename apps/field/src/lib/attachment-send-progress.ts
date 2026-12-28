import { useSyncExternalStore } from 'react'

// How far a message's files have gone, between 0 and 1. In memory only: after a
// restart the bubble says « En attente » again until the lane picks the message up.
const progress = new Map<string, number>()
const listeners = new Set<() => void>()

function notify(): void {
	for (const listener of listeners) listener()
}

export function setSendProgress(entryId: string, fraction: number): void {
	progress.set(entryId, Math.min(1, Math.max(0, fraction)))
	notify()
}

export function clearSendProgress(entryId: string): void {
	if (progress.delete(entryId)) notify()
}

export function readSendProgress(entryId: string): number | null {
	return progress.get(entryId) ?? null
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

export function useSendProgress(entryId: string): number | null {
	return useSyncExternalStore(subscribe, () => readSendProgress(entryId))
}
