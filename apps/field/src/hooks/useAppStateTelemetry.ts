import { useEffect, useRef } from 'react'
import { AppState, type AppStateStatus } from 'react-native'

import { computeAppStateTransition } from '../lib/app-state-transition'
import { recordAppStateTransition } from '../lib/monitoring'

// /Sentry FIELD-2 — mounted once at the app root (RootNavigator, alongside
// useSentryIdentity), not per-screen: this needs exactly one subscription for the
// process's whole lifetime, the same reasoning `installOnlineManager`/`installFocusManager`
// already follow for their own single AppState/NetInfo listeners.
//
// A thin seam over the native surface, like `online-manager.ts`/`focus-manager.ts`
// themselves — the actual decision (does this transition carry a background duration?)
// lives in the pure, directly-tested `computeAppStateTransition`; nothing here needs
// testing against the native `AppState` module.
export function useAppStateTelemetry(): void {
	const previousStateRef = useRef<AppStateStatus>(AppState.currentState)
	const backgroundEnteredAtRef = useRef<number | null>(null)

	useEffect(() => {
		const subscription = AppState.addEventListener('change', (nextState) => {
			const previousState = previousStateRef.current
			previousStateRef.current = nextState
			if (previousState === nextState) return

			const { backgroundEnteredAt, backgroundDurationMs } = computeAppStateTransition(
				backgroundEnteredAtRef.current,
				nextState,
				Date.now(),
			)
			backgroundEnteredAtRef.current = backgroundEnteredAt
			recordAppStateTransition(previousState, nextState, backgroundDurationMs)
		})
		return () => subscription.remove()
	}, [])
}
