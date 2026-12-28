import { useEffect } from 'react'

import { locationProvider } from '../lib/location'

// Keeps the location SDK awake while a Sortie en solo runs on this phone,
// and hands it back to the usual settings when the Sortie ends: here, from the PC (the next
// `field.missionContext`), or queued in the outbox.
//
// `known` guards the cold start. Until the server has answered or an end is queued, "no
// Sortie" may only mean "not loaded yet"; the provider already re-read the stored Sortie
// itself before `ready()`, and switching it back to the usual settings for a second would
// cost a `reset()` and a fix for nothing.
export function useSoloOutingAwake({
	outingId,
	endPending,
	loaded,
}: {
	outingId: string | null
	endPending: boolean
	loaded: boolean
}): void {
	const running = outingId !== null && !endPending
	const known = loaded || endPending
	useEffect(() => {
		if (!running && !known) return
		void locationProvider.setSoloOutingAwake(running)
	}, [running, known])
}
