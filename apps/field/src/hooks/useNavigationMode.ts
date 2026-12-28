import { useCallback, useEffect, useRef, useState } from 'react'

import { wasArrivalSignalled } from '../lib/arrival-signal'
import { useKeepAwake } from './useKeepAwake'

// Navigation mode: the map rotates heading-up, the screen is
// kept awake, and the next route instruction is surfaced. Never
// persisted — always off on launch, regardless of which mode the app was left
// in last session (a momentary in-the-field mode, not a stable display
// preference like the basemap/labels). Replaces the old always-on
// north-up/heading-up compass toggle: heading-up is no longer a
// standalone gesture, only a facet of Navigation mode, which itself is only
// reachable when a POI is assigned.
// Navigation dropped at an arrival, to resume toward the next destination.
export interface NavigationResume {
	pending: boolean
	cancel: () => void
}

export function useNavigationMode(destinationId: string | undefined) {
	const hasDestination = destinationId !== undefined
	const [navigationMode, setNavigationMode] = useState(false)
	// Navigating when the destination ended in an arrival, the Tournée's next destination
	// (by « Naviguer » or the server's own passage) is navigated to as well. A recall does not
	// count. The Tournée cancels it when nothing follows (`useCancelResumeWhenTourEnds`); a
	// gesture on navigation replaces it.
	const [resumePending, setResumePending] = useState(false)
	const lastDestinationId = useRef(destinationId)
	if (destinationId !== undefined) lastDestinationId.current = destinationId
	// Navigation mode only exists relative to an assigned destination; if
	// the assignment is cleared (arrived, unassigned, ended) while navigating,
	// drop back to the plain north-up map rather than stranding the user in a
	// heading-up, screen-locked mode with nothing to navigate to.
	useEffect(() => {
		if (navigationMode && !hasDestination) {
			setNavigationMode(false)
			const lastId = lastDestinationId.current
			setResumePending(lastId !== undefined && wasArrivalSignalled(lastId))
		} else if (resumePending && hasDestination) {
			setNavigationMode(true)
			setResumePending(false)
		}
	}, [navigationMode, hasDestination, resumePending])
	// Hold the screen wake-lock for exactly as long as Navigation mode is
	// active (released on exit or when the map screen unmounts, see useKeepAwake).
	useKeepAwake(navigationMode)
	const choose = useCallback((on: boolean) => {
		setResumePending(false)
		setNavigationMode(on)
	}, [])
	const cancel = useCallback(() => setResumePending(false), [])
	const resume: NavigationResume = { pending: resumePending, cancel }
	return { navigationMode, setNavigationMode: choose, resume }
}

// The Tournée cancels a pending resume when nothing follows the arrival (a lone
// Dépêche, the last leg). A later Dépêche is not navigated to by itself.
export function useCancelResumeWhenTourEnds(continues: boolean, resume: NavigationResume) {
	const { pending, cancel } = resume
	useEffect(() => {
		if (pending && !continues) cancel()
	}, [pending, continues, cancel])
}
